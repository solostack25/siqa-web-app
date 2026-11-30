// siqa.us/qibla — a compass that points to the Kaaba from where you are.
//
// The direction comes from your prayer location (Prayer times › location) and the adhan
// library's great-circle qibla bearing. The phone's compass turns the dial:
// - phone app: expo-location's heading (true north when the phone knows it)
// - iPhone Safari: webkitCompassHeading, after the user allows motion access
// - Android Chrome: deviceorientationabsolute
// On a computer (no compass) it shows the bearing from north instead.
import { useEffect, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';
import { Coordinates, Qibla } from 'adhan';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DesktopShell } from '../components/DesktopShell';
import { Button, IconButton } from '../components/ui';
import { font, space, type, useDS } from '../lib/ds';
import { goBack } from '../lib/goBack';
import { usePrayerSettings } from '../lib/prayer';

const ALIGNED_DEG = 4;

const CARDINAL = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
const cardinal = (deg: number) => CARDINAL[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
/** Signed shortest turn from a to b, -180..180 (positive = turn right). */
const turn = (from: number, to: number) => ((to - from + 540) % 360) - 180;

type Source = 'none' | 'asking' | 'live' | 'denied' | 'unsupported';

function useHeading(): { heading: number | null; source: Source; start: () => void } {
  const [heading, setHeading] = useState<number | null>(null);
  const [source, setSource] = useState<Source>('none');
  const sub = useRef<{ remove: () => void } | null>(null);
  const smooth = useRef<number | null>(null);

  const push = (h: number) => {
    // Light smoothing so the dial doesn't jitter, along the shorter way round.
    const prev = smooth.current;
    const next = prev == null ? h : (prev + turn(prev, h) * 0.25 + 360) % 360;
    smooth.current = next;
    setHeading(next);
  };

  const start = async () => {
    if (Platform.OS !== 'web') {
      setSource('asking');
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') { setSource('denied'); return; }
      sub.current?.remove();
      sub.current = await Location.watchHeadingAsync((h) => push(h.trueHeading >= 0 ? h.trueHeading : h.magHeading));
      setSource('live');
      return;
    }
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) { setSource('unsupported'); return; }
    const DOE = (window as any).DeviceOrientationEvent;
    try {
      if (typeof DOE.requestPermission === 'function') {
        setSource('asking');
        const r = await DOE.requestPermission();
        if (r !== 'granted') { setSource('denied'); return; }
      }
    } catch { setSource('denied'); return; }
    const onIos = (e: any) => { if (typeof e.webkitCompassHeading === 'number') { push(e.webkitCompassHeading); setSource('live'); } };
    const onAbs = (e: DeviceOrientationEvent) => { if (e.absolute && e.alpha != null) { push((360 - e.alpha) % 360); setSource('live'); } };
    window.addEventListener('deviceorientation', onIos as any, true);
    window.addEventListener('deviceorientationabsolute' as any, onAbs as any, true);
    sub.current = {
      remove: () => {
        window.removeEventListener('deviceorientation', onIos as any, true);
        window.removeEventListener('deviceorientationabsolute' as any, onAbs as any, true);
      },
    };
    // No reading after a few seconds: this device has no compass (most computers).
    setTimeout(() => setSource((s) => (s === 'live' ? s : 'unsupported')), 3000);
  };

  useEffect(() => {
    // Android browsers and the phone app can start right away; iPhone Safari needs a tap first.
    const needsTap = Platform.OS === 'web' && typeof window !== 'undefined' && typeof (window as any).DeviceOrientationEvent?.requestPermission === 'function';
    if (!needsTap) start();
    return () => sub.current?.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { heading, source, start };
}

export default function QiblaScreen() {
  const { c } = useDS();
  const insets = useSafeAreaInsets();
  const [settings] = usePrayerSettings();
  const loc = settings.location;
  const bearing = loc ? Qibla(new Coordinates(loc.lat, loc.lon)) : null;
  const { heading, source, start } = useHeading();

  const live = source === 'live' && heading != null && bearing != null;
  const offset = live ? turn(heading!, bearing!) : null;
  const aligned = offset != null && Math.abs(offset) <= ALIGNED_DEG;

  // A tap you can feel when you line up (phone app).
  const wasAligned = useRef(false);
  useEffect(() => {
    if (aligned && !wasAligned.current && Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    wasAligned.current = aligned;
  }, [aligned]);

  // The dial turns so its N points north; the Kaaba sits at the qibla bearing on it.
  const dialRotation = live ? -heading! : 0;
  const SIZE = 300;
  const gold = c.gold;

  const headline = !loc ? 'Set your location'
    : aligned ? 'Facing the qibla'
    : offset != null ? `Turn ${offset > 0 ? 'right' : 'left'} ${Math.abs(Math.round(offset))}°`
    : `${Math.round(bearing!)}° from north`;
  const sub = !loc ? 'The qibla direction is worked out from your prayer location.'
    : live ? `Qibla is ${Math.round(bearing!)}° (${cardinal(bearing!)}) from ${loc.label}.`
    : source === 'unsupported' ? `This device has no compass. Face ${cardinal(bearing!)}, ${Math.round(bearing!)}° from north.`
    : source === 'denied' ? 'Compass access was turned off. Allow motion and orientation for siqa.us in your settings.'
    : `From ${loc.label}.`;

  return (
    <DesktopShell>
      <View style={{ flex: 1, backgroundColor: '#0a0f1c', paddingTop: Math.max(insets.top, space[4]), paddingBottom: insets.bottom + space[6] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[3] }}>
          <IconButton icon="chevron-back" label="Back" color="#ffffff" onPress={() => goBack('/prayer')} />
          <Text style={[type.headline, { color: '#edf1f7', flex: 1, textAlign: 'center', marginRight: 44 }]} accessibilityRole="header">Qibla</Text>
        </View>

        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[6], paddingHorizontal: space[5] }}>
          <View style={{ alignItems: 'center', gap: 6 }} accessibilityLiveRegion="polite">
            <Text style={[type.title1, { color: aligned ? '#d4ac73' : '#edf1f7', textAlign: 'center' }]}>{headline}</Text>
            <Text style={[type.callout, { color: '#9facc4', textAlign: 'center', maxWidth: 320 }]}>{sub}</Text>
          </View>

          {loc ? (
            <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}
              accessible accessibilityRole="image"
              accessibilityLabel={live ? headline : `Qibla ${Math.round(bearing!)} degrees from north`}>
              {/* Fixed marker at the top: where your phone is pointing. */}
              <View style={{ position: 'absolute', top: -14, width: 0, height: 0, borderLeftWidth: 10, borderRightWidth: 10, borderTopWidth: 14, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: aligned ? '#d4ac73' : '#edf1f7', zIndex: 2 }} />
              <View style={{
                width: SIZE, height: SIZE, borderRadius: SIZE / 2, borderWidth: 2, borderColor: aligned ? '#d4ac73' : '#243049',
                backgroundColor: '#141c30', transform: [{ rotate: `${dialRotation}deg` }],
                ...(aligned ? { boxShadow: '0px 0px 40px rgba(212,172,115,0.45)' } as any : null),
              }}>
                {['N', 'E', 'S', 'W'].map((l, i) => (
                  <Text key={l} style={[font(700), {
                    position: 'absolute', left: SIZE / 2 - 10, top: SIZE / 2 - 10, width: 20, textAlign: 'center', fontSize: 15,
                    color: l === 'N' ? '#edf1f7' : '#7e89a3',
                    transform: [{ rotate: `${i * 90}deg` }, { translateY: -(SIZE / 2 - 22) }, { rotate: `${-i * 90 - dialRotation}deg` }],
                  }]}>{l}</Text>
                ))}
                {Array.from({ length: 36 }).map((_, i) => (
                  <View key={i} style={{
                    position: 'absolute', left: SIZE / 2 - 1, top: SIZE / 2 - 1, width: 2, height: i % 9 === 0 ? 0 : 8, backgroundColor: '#243049',
                    transform: [{ rotate: `${i * 10}deg` }, { translateY: -(SIZE / 2 - 8) }],
                  }} />
                ))}
                {/* The qibla: a line from the centre out to the Kaaba at its bearing. */}
                <View style={{ position: 'absolute', left: SIZE / 2 - 2, top: SIZE / 2 - (SIZE / 2 - 46), width: 4, height: SIZE / 2 - 46, borderRadius: 2, backgroundColor: gold,
                  transformOrigin: 'bottom center', transform: [{ rotate: `${bearing}deg` }] } as any} />
                <View style={{ position: 'absolute', left: SIZE / 2 - 18, top: SIZE / 2 - 18, width: 36, height: 36,
                  transform: [{ rotate: `${bearing}deg` }, { translateY: -(SIZE / 2 - 34) }, { rotate: `${-bearing! - dialRotation}deg` }] }}>
                  <View style={{ flex: 1, borderRadius: 8, backgroundColor: '#111111', borderWidth: 2, borderColor: gold, alignItems: 'center', justifyContent: 'center' }}>
                    <View style={{ width: '100%', height: 4, backgroundColor: gold, marginTop: -6 }} />
                  </View>
                </View>
                <View style={{ position: 'absolute', left: SIZE / 2 - 6, top: SIZE / 2 - 6, width: 12, height: 12, borderRadius: 6, backgroundColor: '#edf1f7' }} />
              </View>
            </View>
          ) : (
            <Button label="Set my location" icon="location-outline" variant="gold" onPress={() => router.push('/prayer' as any)} />
          )}

          {loc && source !== 'live' && source !== 'unsupported' ? (
            <Button label={source === 'asking' ? 'Waiting for permission…' : 'Use my phone’s compass'} icon="compass-outline" variant="gold" onPress={start} disabled={source === 'asking'} />
          ) : null}
        </View>

        {loc && live ? (
          <View style={{ paddingHorizontal: space[6] }}>
            <Text style={[type.caption, { color: '#7e89a3', textAlign: 'center' }]}>
              Hold your phone flat, away from metal and magnets. If it seems off, move it in a figure 8 to recalibrate.
            </Text>
          </View>
        ) : null}
      </View>
    </DesktopShell>
  );
}

