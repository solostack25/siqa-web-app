// Travel mode: plan a drive and find masjids, halal food and rest stops along it.
//
// POST /api/travel  { from: { lat, lng } | "address", to: "address" }
//   → { route: { minutes, miles, poly, mapPath }, stops: [...] }
// GET  /api/travel?map=<encoded path>&m=<lat,lng,kind;...>  → the route map image (PNG)
//
// Google Maps Platform, server side only, so the key never reaches the app:
//   Routes API (computeRoutes) for the route, Places API (New) searchText with
//   searchAlongRouteParameters for stops, and Maps Static API for the map image.
// Env (Vercel): GOOGLE_MAPS_API_KEY. Without it, POST answers { connected: false }.
//
// "Clean restrooms": a stop is marked from Google reviews that say so, plus Siqa travelers'
// own ratings (public.travel_stop_ratings). Signed-in users only, to keep Google costs in check.

const SUPABASE_URL = 'https://eixlmylbqqrfazjlgxcz.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_hGOrpdHS1fwFYwXGI8tN2g_Yeuzchmj';

const SEARCHES = [
  { kind: 'masjid', q: 'mosque masjid' },
  { kind: 'halal', q: 'halal restaurant' },
  { kind: 'rest', q: 'rest area' },
  { kind: 'rest', q: 'travel center' },
];

const CLEAN_RE = /\b(clean|spotless|well[- ]kept|tidy)\b[^.!?]{0,40}\b(restroom|bathroom|toilet|washroom|wudu)s?\b|\b(restroom|bathroom|toilet|washroom|wudu)s?\b[^.!?]{0,40}\b(clean|spotless|well[- ]kept|tidy)\b/i;
const DIRTY_RE = /\b(dirty|filthy|gross|disgusting|nasty|out of order)\b[^.!?]{0,40}\b(restroom|bathroom|toilet)s?\b|\b(restroom|bathroom|toilet)s?\b[^.!?]{0,40}\b(dirty|filthy|gross|disgusting|nasty|out of order)\b/i;

async function userId(jwt) {
  if (!jwt) return null;
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${jwt}` } });
  if (!r.ok) return null;
  const u = await r.json().catch(() => null);
  return u?.id || null;
}

// ── Polyline helpers (Google's encoded polyline format) ─────────────
function decode(str) {
  const pts = []; let i = 0, lat = 0, lng = 0;
  while (i < str.length) {
    for (const k of [0, 1]) {
      let b, shift = 0, result = 0;
      do { b = str.charCodeAt(i++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
      const d = result & 1 ? ~(result >> 1) : result >> 1;
      if (k === 0) lat += d; else lng += d;
    }
    pts.push([lat / 1e5, lng / 1e5]);
  }
  return pts;
}
function encode(pts) {
  let out = '', pl = 0, pg = 0;
  const enc = (v) => { v = v < 0 ? ~(v << 1) : v << 1; let s = ''; while (v >= 0x20) { s += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); };
  for (const [a, b] of pts) { const la = Math.round(a * 1e5), lo = Math.round(b * 1e5); out += enc(la - pl) + enc(lo - pg); pl = la; pg = lo; }
  return out;
}
const toRad = (d) => (d * Math.PI) / 180;
function miles(a, b) {
  const R = 3958.8, dLat = toRad(b[0] - a[0]), dLng = toRad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
/** How far along the route (miles from the start) a point is, by its nearest route point. */
function alongRoute(pts, cum, p) {
  let best = 0, bestD = Infinity;
  for (let i = 0; i < pts.length; i += Math.max(1, Math.floor(pts.length / 2000))) {
    const d = miles(pts[i], p);
    if (d < bestD) { bestD = d; best = i; }
  }
  return { at: cum[best], off: bestD };
}

async function g(url, key, body, fieldMask) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': fieldMask },
    body: JSON.stringify(body),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d?.error?.message || `Google ${r.status}`);
  return d;
}

const place = (from) => (typeof from === 'string' ? { address: from } : { location: { latLng: { latitude: from.lat, longitude: from.lng } } });

async function siqaRatings(ids, jwt) {
  if (!ids.length) return {};
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/travel_stop_rating_counts`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${jwt}`, 'content-type': 'application/json' },
    body: JSON.stringify({ p_ids: ids }),
  });
  const rows = r.ok ? await r.json().catch(() => []) : [];
  return Object.fromEntries(rows.map((x) => [x.place_id, { clean: x.clean, ok: x.ok, skip: x.skip, mine: x.mine }]));
}

async function plan(key, from, to, jwt) {
  const rd = await g('https://routes.googleapis.com/directions/v2:computeRoutes', key, {
    origin: place(from), destination: place(to), travelMode: 'DRIVE', routingPreference: 'TRAFFIC_AWARE', units: 'IMPERIAL',
  }, 'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline');
  const route = rd.routes?.[0];
  if (!route) return { error: 'No driving route found between those places.' };
  const poly = route.polyline.encodedPolyline;
  const pts = decode(poly);
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + miles(pts[i - 1], pts[i]));

  const results = await Promise.all(SEARCHES.map((s) =>
    g('https://places.googleapis.com/v1/places:searchText', key, {
      textQuery: s.q,
      searchAlongRouteParameters: { polyline: { encodedPolyline: poly } },
      pageSize: 20,
    }, 'places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.currentOpeningHours.openNow,places.googleMapsUri,places.reviews.text.text')
      .then((d) => ({ s, d }))
      .catch(() => ({ s, d: { places: [] } }))));

  const seen = new Map();
  for (const { s, d } of results) {
    (d.places || []).forEach((p) => {
      if (seen.has(p.id)) return;
      const ll = [p.location.latitude, p.location.longitude];
      const pos = alongRoute(pts, cum, ll);
      // Extra time to get there and back from the route, at about 45 mph off the highway.
      const detourMin = Math.max(1, Math.round((pos.off * 2) / 0.75));
      const reviews = (p.reviews || []).map((r) => r.text?.text || '');
      const cleanRev = reviews.filter((t) => CLEAN_RE.test(t)).length;
      const dirtyRev = reviews.filter((t) => DIRTY_RE.test(t)).length;
      seen.set(p.id, {
        id: p.id,
        kind: s.kind,
        name: p.displayName?.text || 'Unnamed',
        address: p.formattedAddress || '',
        lat: ll[0], lng: ll[1],
        rating: p.rating ?? null,
        ratings: p.userRatingCount ?? 0,
        openNow: p.currentOpeningHours?.openNow ?? null,
        mapsUrl: p.googleMapsUri || null,
        atMile: Math.round(pos.at),
        offMiles: Math.round(pos.off * 10) / 10,
        detourMin,
        reviewsClean: cleanRev > dirtyRev ? cleanRev : 0,
      });
    });
  }
  // Off the route by more than 8 miles isn't "along the way".
  const stops = [...seen.values()].filter((x) => x.offMiles <= 8).sort((a, b) => a.atMile - b.atMile);
  const siqa = await siqaRatings(stops.map((x) => x.id), jwt);
  for (const x of stops) x.siqa = siqa[x.id] || null;

  // Map path: thinned to keep the image URL short.
  const step = Math.max(1, Math.ceil(pts.length / 120));
  const thin = pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
  return {
    route: { minutes: Math.round(parseInt(route.duration, 10) / 60), miles: Math.round(route.distanceMeters / 1609.34), mapPath: encode(thin) },
    stops,
  };
}

module.exports = async function handler(req, res) {
  const key = process.env.GOOGLE_MAPS_API_KEY;

  // Route map image (proxied so the key stays on the server).
  if (req.method === 'GET' && req.query?.map) {
    if (!key) { res.statusCode = 404; return res.end(); }
    const markers = String(req.query.m || '').split(';').filter(Boolean).slice(0, 40).map((s) => {
      const [lat, lng, kind] = s.split(',');
      const color = kind === 'masjid' ? '0x1b6b4a' : kind === 'halal' ? '0xa8843f' : '0x111111';
      return `markers=size:tiny%7Ccolor:${color}%7C${Number(lat).toFixed(4)},${Number(lng).toFixed(4)}`;
    }).join('&');
    const url = `https://maps.googleapis.com/maps/api/staticmap?size=640x360&scale=2&path=weight:5%7Ccolor:0x0a0f1cff%7Cenc:${encodeURIComponent(String(req.query.map))}&${markers}&key=${key}`;
    const r = await fetch(url);
    res.setHeader('Content-Type', r.headers.get('content-type') || 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.statusCode = r.status;
    return res.end(Buffer.from(await r.arrayBuffer()));
  }

  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.statusCode = 405; return res.json({ error: 'POST only' }); }
  if (!key) return res.json({ connected: false });
  const jwt = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!(await userId(jwt))) { res.statusCode = 401; return res.json({ error: 'Sign in to use travel mode.' }); }
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const { from, to } = body;
    if (!to || !from) { res.statusCode = 400; return res.json({ error: 'Add where you are going.' }); }
    const out = await plan(key, from, to, jwt);
    if (out.error) { res.statusCode = 404; return res.json(out); }
    return res.json(out);
  } catch (e) {
    res.statusCode = 502;
    return res.json({ error: e instanceof Error ? e.message : 'Could not plan the trip.' });
  }
};
