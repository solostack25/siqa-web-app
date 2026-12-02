import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { font } from '../lib/ds';

// Web/PWA only: notices when a new build is deployed and picks it up without the
// user having to close and reopen the home-screen app.
// - App comes back to the foreground with a new build waiting -> reload silently.
// - New build lands while they're looking at the app -> show a tap-to-update bar
//   (never yank the page mid-video, mid-upload or mid-live).
const CHECK_EVERY_MS = 60 * 1000;

export function WebUpdateBanner() {
  const insets = useSafeAreaInsets();
  const [available, setAvailable] = useState(false);
  const loaded = useRef<string | null>(null);
  const stale = useRef(false);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || __DEV__) return;
    let busy = false;

    async function check() {
      if (busy || stale.current) return;
      busy = true;
      try {
        const r = await fetch(`/api/version?t=${Date.now()}`, { cache: 'no-store' });
        if (!r.ok) return;
        const { v } = await r.json();
        if (!v || v === 'dev') return;
        if (loaded.current === null) loaded.current = v;
        else if (v !== loaded.current) {
          stale.current = true;
          setAvailable(true);
        }
      } catch {
        // Offline: try again next time.
      } finally {
        busy = false;
      }
    }

    function onVisible() {
      if (document.visibilityState !== 'visible') return;
      if (stale.current) window.location.reload();
      else check();
    }

    check();
    const id = setInterval(() => { if (document.visibilityState === 'visible') check(); }, CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', onVisible);
    };
  }, []);

  if (!available) return null;

  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 8, left: 0, right: 0, alignItems: 'center', zIndex: 9999 }}>
      <Pressable
        onPress={() => window.location.reload()}
        accessibilityRole="button"
        accessibilityLabel="A new version of Siqa is ready. Tap to update."
        style={{
          flexDirection: 'row', alignItems: 'center', gap: 10,
          backgroundColor: '#0A0F1C', borderColor: '#C9A227', borderWidth: 1,
          paddingVertical: 12, paddingHorizontal: 18, borderRadius: 999,
          shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 4 },
        }}
      >
        <Text style={{ ...font(500), color: '#FFFFFF', fontSize: 15 }}>New version ready</Text>
        <Text style={{ ...font(700), color: '#C9A227', fontSize: 15 }}>Tap to update</Text>
      </Pressable>
    </View>
  );
}
