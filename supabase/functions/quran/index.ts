// Quran content for the Siqa Quran learning feature (free, no paywall).
// Proxies a small whitelist of read-only Quran content endpoints.
// If QF_CLIENT_ID / QF_CLIENT_SECRET are set it uses the Quran Foundation Content API
// (credentials from https://api-docs.quran.foundation). Otherwise it uses api.quran.com v4.
// Responses are cached here and at the CDN; Quran text doesn't change.

const ALLOWED = [
  /^chapters$/,
  /^verses\/by_chapter\/\d{1,3}$/,
  /^recitations\/\d{1,3}\/by_chapter\/\d{1,3}$/,
  /^chapter_recitations\/\d{1,3}\/\d{1,3}$/,
];
const QUERY_KEYS = ['language', 'words', 'word_fields', 'fields', 'per_page', 'page', 'translations', 'segments', 'word_translation_language'];

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

const cache = new Map<string, { at: number; body: string }>();
let token: { value: string; exp: number } | null = null;

async function qfToken(id: string, secret: string) {
  if (token && token.exp > Date.now() + 60_000) return token.value;
  const r = await fetch('https://oauth2.quran.foundation/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: 'Basic ' + btoa(`${id}:${secret}`) },
    body: 'grant_type=client_credentials&scope=content',
  });
  if (!r.ok) throw new Error('token ' + r.status);
  const j = await r.json();
  token = { value: j.access_token, exp: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return token.value;
}

async function upstream(path: string, qs: string) {
  const id = Deno.env.get('QF_CLIENT_ID');
  const secret = Deno.env.get('QF_CLIENT_SECRET');
  if (id && secret) {
    try {
      const t = await qfToken(id, secret);
      const r = await fetch(`https://apis.quran.foundation/content/api/v4/${path}${qs}`, { headers: { 'x-auth-token': t, 'x-client-id': id } });
      if (r.ok) return await r.text();
    } catch (_) { /* fall back below */ }
  }
  const r = await fetch(`https://api.quran.com/api/v4/${path}${qs}`, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error('upstream ' + r.status);
  return await r.text();
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const url = new URL(req.url);
  const path = (url.searchParams.get('path') ?? '').replace(/^\/+/, '');
  if (!ALLOWED.some((re) => re.test(path))) return new Response(JSON.stringify({ error: 'not allowed' }), { status: 400, headers: { ...cors, 'Content-Type': 'application/json' } });
  const q = new URLSearchParams();
  for (const k of QUERY_KEYS) { const v = url.searchParams.get(k); if (v != null) q.set(k, v.slice(0, 200)); }
  const qs = q.toString() ? '?' + q.toString() : '';
  const key = path + qs;
  const hit = cache.get(key);
  try {
    const body = hit && Date.now() - hit.at < 86_400_000 ? hit.body : await upstream(path, qs);
    if (!hit || hit.body !== body) cache.set(key, { at: Date.now(), body });
    return new Response(body, { headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=86400' } });
  } catch (e) {
    if (hit) return new Response(hit.body, { headers: { ...cors, 'Content-Type': 'application/json' } });
    return new Response(JSON.stringify({ error: String(e) }), { status: 502, headers: { ...cors, 'Content-Type': 'application/json' } });
  }
});
