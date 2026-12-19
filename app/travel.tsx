// siqa.us/travel — Travel mode: where you're going, and the masjids, halal food and rest stops
// along the way (with restrooms that Google reviews or Siqa travelers say are clean).
// The route and places come from /api/travel (Google Maps, key kept on the server).
import { useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActivityIndicator, Image, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DesktopShell, useIsDesktopWeb } from '../components/DesktopShell';
import { Button, Chip, IconButton, TextField } from '../components/ui';
import { Icon, type SiqaIconName } from '../components/Icon';
import { askToSignIn } from '../components/SignInSheet';
import { radius, space, type, useDS } from '../lib/ds';
import { goBack } from '../lib/goBack';
import { getDeviceCoords } from '../lib/location';
import { supabase } from '../lib/supabase';
import { HEADER_TOP_PADDING } from '../constants/theme';

const API = Platform.OS === 'web' ? '/api/travel' : 'https://www.siqa.us/api/travel';
// The last few places you planned a trip to, kept on this device so you can tap one again.
const RECENT_KEY = 'siqa.travel.recent';

type Kind = 'masjid' | 'halal' | 'rest';
type Stop = {
  id: string; kind: Kind; name: string; address: string; lat: number; lng: number;
  rating: number | null; ratings: number; openNow: boolean | null; mapsUrl: string | null;
  atMile: number; offMiles: number; detourMin: number; reviewsClean: number;
  siqa: { clean: number; ok: number; skip: number; mine: string | null } | null;
};
type Plan = { route: { minutes: number; miles: number; mapPath: string }; stops: Stop[] };
type Filter = 'all' | Kind | 'clean';

const KIND: Record<Kind, { label: string; icon: SiqaIconName }> = {
  masjid: { label: 'Masjid', icon: 'moon-outline' },
  halal: { label: 'Halal food', icon: 'restaurant-outline' },
  rest: { label: 'Rest stop', icon: 'car-outline' },
};

const hrs = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${m} min`);
const isClean = (s: Stop) => s.reviewsClean > 0 || (s.siqa ? s.siqa.clean > s.siqa.skip : false);

export default function TravelScreen() {
  const { c, shadow } = useDS();
  const insets = useSafeAreaInsets();
  const isDesktop = useIsDesktopWeb();
  const [to, setTo] = useState('');
  const [from, setFrom] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [notReady, setNotReady] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [origin, setOrigin] = useState<{ lat: number; lng: number } | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session)).catch(() => setSignedIn(false));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, sess) => setSignedIn(!!sess));
    AsyncStorage.getItem(RECENT_KEY).then((r) => { if (r) setRecent(JSON.parse(r)); }).catch(() => {});
    return () => sub.subscription.unsubscribe();
  }, []);

  function remember(place: string) {
    const next = [place, ...recent.filter((x) => x.toLowerCase() !== place.toLowerCase())].slice(0, 4);
    setRecent(next);
    AsyncStorage.setItem(RECENT_KEY, JSON.stringify(next)).catch(() => {});
  }

  async function go(dest?: string) {
    setErr(''); setNotReady(false);
    const where = (dest ?? to).trim();
    if (dest) setTo(dest);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { askToSignIn('use travel mode'); return; }
    if (!where) { setErr('Where are you going?'); return; }
    setBusy(true);
    let start: { lat: number; lng: number } | string | null = from.trim() || null;
    if (!start) {
      const here = await getDeviceCoords().catch(() => null);
      if (here) { start = { lat: here.lat, lng: here.lon }; setOrigin(start); }
    }
    if (!start) { setBusy(false); setErr('We couldn’t get your location. Type where you’re starting from.'); return; }
    try {
      const r = await fetch(API, {
        method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ from: start, to: where }),
      });
      const d = await r.json().catch(() => ({}));
      if (d.connected === false) { setNotReady(true); return; }
      if (!r.ok) { setErr(d.error || 'Could not plan the trip.'); return; }
      setPlan(d as Plan);
      setFilter('all');
      remember(where);
    } catch {
      setErr('Could not reach Siqa. Check your connection and try again.');
    } finally { setBusy(false); }
  }

  async function rate(s: Stop, rating: 'clean' | 'ok' | 'skip') {
    const { error } = await supabase.rpc('travel_rate_stop', { p_place: s.id, p_rating: rating });
    if (error) return;
    setPlan((p) => p && ({
      ...p,
      stops: p.stops.map((x) => {
        if (x.id !== s.id) return x;
        const prev = x.siqa?.mine as 'clean' | 'ok' | 'skip' | null | undefined;
        const n = { clean: x.siqa?.clean || 0, ok: x.siqa?.ok || 0, skip: x.siqa?.skip || 0, mine: rating as string | null };
        if (prev) n[prev] = Math.max(0, n[prev] - 1);
        n[rating] += 1;
        return { ...x, siqa: n };
      }),
    }));
  }

  const shown = useMemo(() => (plan?.stops || []).filter((s) => filter === 'all' ? true : filter === 'clean' ? isClean(s) : s.kind === filter), [plan, filter]);
  const counts = useMemo(() => {
    const s = plan?.stops || [];
    return { masjid: s.filter((x) => x.kind === 'masjid').length, halal: s.filter((x) => x.kind === 'halal').length, rest: s.filter((x) => x.kind === 'rest').length, clean: s.filter(isClean).length };
  }, [plan]);

  const mapUri = plan
    ? `${Platform.OS === 'web' ? '' : 'https://www.siqa.us'}/api/travel?map=${encodeURIComponent(plan.route.mapPath)}&m=${encodeURIComponent(plan.stops.slice(0, 40).map((s) => `${s.lat.toFixed(4)},${s.lng.toFixed(4)},${s.kind}`).join(';'))}`
    : null;
  const fullRouteUrl = plan
    ? `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin ? `${origin.lat},${origin.lng}` : from)}&destination=${encodeURIComponent(to)}&travelmode=driving`
    : null;
  const directionsTo = (s: Stop) =>
    `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}&destination_place_id=${encodeURIComponent(s.id)}&travelmode=driving`;

  return (
    <DesktopShell>
      <ScrollView style={{ flex: 1, backgroundColor: c.bg }} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: space[5], paddingTop: isDesktop ? space[8] : Math.max(insets.top, HEADER_TOP_PADDING - 20), paddingBottom: 80 }}>
        <View style={{ maxWidth: 720, width: '100%', alignSelf: 'center', gap: space[5] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: -8 }}>
            <IconButton icon="chevron-back" label="Back" onPress={() => goBack('/home')} />
          </View>
          <View style={{ gap: space[2] }}>
            <Text style={[isDesktop ? type.display : type.title1, { color: c.ink }]} accessibilityRole="header">Travel mode</Text>
            <Text style={[type.callout, { color: c.ink2 }]}>Masjids, halal food and rest stops along your drive, with restrooms people say are clean.</Text>
          </View>

          <View style={[{ backgroundColor: c.surface, borderRadius: radius.xl, padding: space[4], gap: space[3] }, shadow('card')]}>
            {signedIn === false ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], backgroundColor: c.goldTint, borderRadius: radius.lg, padding: space[3] }}>
                <Icon name="person-circle-outline" size={22} color={c.goldInk} />
                <Text style={[type.subhead, { color: c.ink, flex: 1 }]}>Sign in to plan a trip. It’s free.</Text>
                <Button label="Sign in" size="sm" onPress={() => askToSignIn('use travel mode')} />
              </View>
            ) : null}
            <TextField label="Where to?" value={to} onChangeText={setTo} placeholder="City, address or place" returnKeyType="search" onSubmitEditing={() => go()} autoCapitalize="words" />
            {recent.length && !plan ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {recent.map((r) => <Chip key={r} label={r} icon="time-outline" selected={false} onPress={() => go(r)} />)}
              </View>
            ) : null}
            <TextField label="From" value={from} onChangeText={setFrom} placeholder="My location" help="Leave this blank to start from where you are now." returnKeyType="search" onSubmitEditing={() => go()} autoCapitalize="words" />
            <Button label={busy ? 'Planning…' : 'Plan my trip'} icon="navigate-outline" size="lg" onPress={() => go()} loading={busy} />
            {err ? <Text style={[type.subhead, { color: c.danger }]}>{err}</Text> : null}
            {notReady ? <Text style={[type.subhead, { color: c.ink2 }]}>Travel mode is almost ready. It switches on once Siqa’s maps connection is set up.</Text> : null}
          </View>

          {busy ? <ActivityIndicator color={c.brand} /> : null}

          {plan ? (
            <View style={{ gap: space[4] }}>
              <View style={{ gap: space[2] }}>
                <Text style={[type.title2, { color: c.ink }]}>{hrs(plan.route.minutes)} · {plan.route.miles} mi</Text>
                {mapUri ? (
                  <Image source={{ uri: mapUri }} accessibilityLabel="Map of your route and the stops along it"
                    style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: radius.lg, backgroundColor: c.bgSunk }} resizeMode="cover" />
                ) : null}
                <View style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}>
                  {fullRouteUrl ? <Button label="Open in Google Maps" icon="map-outline" variant="secondary" size="md" onPress={() => Linking.openURL(fullRouteUrl)} /> : null}
                </View>
              </View>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} accessibilityRole="radiogroup">
                <Chip label={`All · ${plan.stops.length}`} selected={filter === 'all'} onPress={() => setFilter('all')} />
                <Chip label={`Masjids · ${counts.masjid}`} selected={filter === 'masjid'} onPress={() => setFilter('masjid')} />
                <Chip label={`Halal food · ${counts.halal}`} selected={filter === 'halal'} onPress={() => setFilter('halal')} />
                <Chip label={`Rest stops · ${counts.rest}`} selected={filter === 'rest'} onPress={() => setFilter('rest')} />
                <Chip label={`Clean restrooms · ${counts.clean}`} selected={filter === 'clean'} onPress={() => setFilter('clean')} />
              </View>

              {shown.length === 0 ? (
                <Text style={[type.callout, { color: c.ink2 }]}>Nothing like that along this route yet.</Text>
              ) : shown.map((s) => (
                <View key={s.id} style={[{ backgroundColor: c.surface, borderRadius: radius.lg, padding: space[4], gap: space[3] }, shadow('card')]}>
                  <View style={{ flexDirection: 'row', gap: space[3] }}>
                    <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: s.kind === 'masjid' ? c.seedTint : s.kind === 'halal' ? c.goldTint : c.surfaceSoft, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name={KIND[s.kind].icon} size={20} color={s.kind === 'masjid' ? c.seed : s.kind === 'halal' ? c.goldInk : c.ink} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text style={[type.headline, { color: c.ink }]} numberOfLines={2}>{s.name}</Text>
                      <Text style={[type.caption, { color: c.ink2 }]}>
                        {KIND[s.kind].label} · mile {s.atMile} · {s.offMiles < 0.3 ? 'right off the route' : `${s.offMiles} mi off, ~${s.detourMin} min`}
                        {s.openNow === true ? ' · Open now' : s.openNow === false ? ' · Closed now' : ''}
                      </Text>
                      {s.rating ? <Text style={[type.caption, { color: c.ink2 }]}>{s.rating.toFixed(1)} on Google ({s.ratings})</Text> : null}
                    </View>
                  </View>

                  {isClean(s) ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: c.seedTint, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
                      <Icon name="sparkles-outline" size={14} color={c.seed} />
                      <Text style={[type.micro, { color: c.seed }]}>
                        Clean restrooms{s.siqa?.clean ? ` · ${s.siqa.clean} Siqa traveler${s.siqa.clean === 1 ? '' : 's'}` : ''}{s.reviewsClean ? ` · ${s.reviewsClean} review${s.reviewsClean === 1 ? '' : 's'}` : ''}
                      </Text>
                    </View>
                  ) : null}

                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                    <Button label="Directions" icon="navigate-outline" size="sm" onPress={() => Linking.openURL(directionsTo(s))} />
                    <Text style={[type.micro, { color: c.ink3, marginLeft: 4 }]}>Restrooms:</Text>
                    {(['clean', 'ok', 'skip'] as const).map((r) => (
                      <Pressable key={r} onPress={() => rate(s, r)} accessibilityRole="button" accessibilityState={{ selected: s.siqa?.mine === r }}
                        accessibilityLabel={`Rate restrooms ${r === 'skip' ? 'skip it' : r}`}
                        style={{ minHeight: 34, paddingHorizontal: 12, borderRadius: radius.pill, justifyContent: 'center', backgroundColor: s.siqa?.mine === r ? c.primary : c.surfaceSoft }}>
                        <Text style={[type.buttonSm, { color: s.siqa?.mine === r ? c.onPrimary : c.ink }]}>{r === 'clean' ? 'Clean' : r === 'ok' ? 'OK' : 'Skip it'}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ))}
              <Text style={[type.micro, { color: c.ink3 }]}>Places, reviews and the map are from Google. Restroom ratings are from Siqa travelers. Check halal status with the restaurant.</Text>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </DesktopShell>
  );
}

