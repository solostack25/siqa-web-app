import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { Stack, router, usePathname } from 'expo-router';
import { rememberDashboard, forgetDashboard, isDashboardTool } from '../lib/dashReturn';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { supabase } from '../lib/supabase';
import { finishSocialSignIn } from '../lib/socialAuth';
import { consumeSignupIntent, consumePendingInvite, consumeReturnTo, INTENT_ROUTE } from '../lib/signupIntent';
import * as SplashScreen from 'expo-splash-screen';
import { ThemeProvider, useTheme, DarkColors, LightColors } from '../lib/theme';
import { Colors } from '../constants/colors';
import { SearchProvider } from '../contexts/SearchContext';
import { IS_MARKETPLACE_SITE, IS_DASHBOARD_SITE, isBlockedOnSite, isOffDashboard } from '../lib/site';
import { ToastHost } from '../components/Toast';
import { WebUpdateBanner } from '../components/WebUpdateBanner';
import { SignInSheetHost } from '../components/SignInSheet';
import { TermsGate } from '../components/TermsGate';
import { STRIPE_PUBLISHABLE_KEY } from '../lib/stripeKey';
import { useOtaUpdates } from '../lib/useOtaUpdates';
import { useFonts } from 'expo-font';
import { FONT_FILES } from '../lib/ds';
import { PrayerBanner } from '../components/prayer/PrayerBanner';
import { usePrayerNotifications } from '../lib/prayerNotifications';
import { usePrayerWidget } from '../lib/prayerWidget';
import { registerServiceWorker } from '../lib/webPush';

// Stripe's native module doesn't support web — only import on native platforms.
const StripeProvider =
  Platform.OS === 'web'
    ? ({ children }: any) => children
    : require('@stripe/stripe-react-native').StripeProvider;

export const unstable_settings = {
  initialRouteName: '(tabs)',
};

SplashScreen.preventAutoHideAsync();


function AppContent() {
  const { isDark, mode, colors: C } = useTheme();
  const [initialized, setInitialized] = useState(false);
  // Brand fonts (Inter + Inter Tight). Wait for them briefly so screens don't
  // flash the system font, but never block the app on it.
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  const [fontWaitOver, setFontWaitOver] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setFontWaitOver(true), 1500);
    return () => clearTimeout(t);
  }, []);
  // Web/PWA: keep the push service worker registered (prayer + live notifications).
  useEffect(() => { registerServiceWorker(); }, []);

  // Keep legacy static Colors imports in sync before screens render.
  // This is important because many existing screens build StyleSheet values from Colors.
  Object.assign(Colors, isDark ? DarkColors : LightColors);

  useEffect(() => {
    supabase.auth.getSession().then(() => setInitialized(true));

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        // Apple/Google sign-ins come back through the URL on the web.
        // Deferred: calling Supabase inside this callback can deadlock the client.
        if (event === 'SIGNED_IN') setTimeout(async () => {
          await finishSocialSignIn(session).catch(() => {});
          // Opened a claim invite while signed out: take them back to accept it.
          const invite = consumePendingInvite();
          if (invite) {
            router.replace({ pathname: '/claim', params: { invite } } as any);
            return;
          }
          // Picked "Seller" on Create Account, then went through Apple/Google:
          // land on Sell on Siqa instead of the home feed.
          const provider = session?.user?.app_metadata?.provider;
          if (provider === 'google' || provider === 'apple') {
            const intent = consumeSignupIntent();
            if (intent) { consumeReturnTo(); router.replace(INTENT_ROUTE[intent] as any); return; }
            // Started from the sign-in sheet: back to the page they were on.
            const back = consumeReturnTo();
            if (back) router.replace(back as any);
          }
        }, 0);
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  // Marketplace site (marketplace.thesiqaapp.com): Shop is home, and the
  // video and nonprofit pages aren't part of it - send those to the Shop.
  const pathname = usePathname();
  // Remember where in the dashboard you were, so tools it opens keep its frame and Back returns there.
  useEffect(() => {
    if (pathname === '/manage') rememberDashboard();
    else if (!isDashboardTool(pathname)) forgetDashboard();
  }, [pathname]);
  useEffect(() => {
    if (!initialized || !IS_MARKETPLACE_SITE) return;
    if (isBlockedOnSite(pathname)) router.replace('/marketplace' as any);
  }, [initialized, pathname]);

  // Dashboard site (dashboard.siqa.us): only the dashboard and the tools it opens.
  useEffect(() => {
    if (!initialized || !IS_DASHBOARD_SITE) return;
    if (isOffDashboard(pathname)) router.replace('/manage' as any);
  }, [initialized, pathname]);
  useEffect(() => {
    if (!IS_DASHBOARD_SITE || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const fix = () => { document.title = 'Siqa Dashboard'; };
    fix();
    const t = setTimeout(fix, 300);
    return () => clearTimeout(t);
  }, [pathname]);

  useEffect(() => {
    if (!IS_MARKETPLACE_SITE || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const want = 'Siqa Marketplace';
    // Expo Router may set its own title per screen; put the site name back.
    const fix = () => { document.title = want; };
    fix();
    const t = setTimeout(fix, 300);
    return () => clearTimeout(t);
  }, [pathname]);

  const ready = initialized && (fontsLoaded || !!fontError || fontWaitOver);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  const stripeProps =
    Platform.OS === 'web'
      ? {}
      : {
          publishableKey: STRIPE_PUBLISHABLE_KEY,
          merchantIdentifier: 'merchant.com.siqa.app',
        };

  // ScrollViewStyleReset (in app/+html.tsx) locks #root/body/html to
  // exactly height:100% with body{overflow:hidden} — a fixed, non-
  // scrolling viewport frame by design, with each screen expected to
  // manage its own scrolling inside it. But Expo Router's Stack wraps
  // every screen in its own transition container (for slide_from_right
  // etc.), which isn't part of that #root/body/html chain — breaking
  // it, so a screen's own height:100%/flex:1 had nothing real to
  // measure against and collapsed to fit its (very tall) content
  // instead of the viewport. That let the page overflow past body's
  // own painted background, showing raw white beneath. Rather than
  // patch every individual screen and Expo Router's internal wrapper,
  // this puts one solid, explicitly full-height backdrop at the true
  // app root, above all of that, so background coverage never depends
  // on any wrapper in between doing the right thing.
  //
  // First pass used minHeight:100vh here, which was wrong — minHeight
  // lets the box grow taller than the viewport when a screen's content
  // is tall (which it always is), so the whole app grew past one
  // screen's height and pushed the bottom tab bar down off-screen
  // instead of keeping it pinned. This needs a hard height:100vh clamp
  // (plus overflow:hidden as a backstop) so the root never grows —
  // every screen's own internal scrolling absorbs the extra content
  // instead, same as ScrollViewStyleReset already does for body itself.
  const rootBackdropStyle =
    Platform.OS === 'web'
      // 100dvh, not 100vh: in mobile Safari 100vh is taller than the visible
      // area, which pushed the bottom tab bar under the browser toolbar.
      ? { flex: 1, backgroundColor: C.bg, height: '100dvh' as any, overflow: 'hidden' as any }
      : { flex: 1, backgroundColor: C.bg };

  return (
    <View style={rootBackdropStyle}>
    <StripeProvider {...stripeProps}>
      <StatusBar style={isDark ? 'light' : 'dark'} backgroundColor={isDark ? '#0A0D0B' : '#F5F3EE'} />
      <Stack key={`${mode}-${isDark ? 'dark' : 'light'}`} screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="cart" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="messages/index" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="messages/[id]" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="sell" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="listing-create" options={{ headerShown: false, animation: 'slide_from_bottom', gestureEnabled: true }} />
        <Stack.Screen name="seller-dashboard" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="orders" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="notification-settings" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="unsubscribe" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen name="checkout" options={{ headerShown: false, presentation: 'modal' }} />
        <Stack.Screen name="order-success" options={{ headerShown: false, presentation: 'modal' }} />
        <Stack.Screen name="donate" options={{ headerShown: false, presentation: 'modal' }} />
        <Stack.Screen name="donate-success" options={{ headerShown: false, presentation: 'modal' }} />
        <Stack.Screen name="org-register" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="settings" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="gem-upload" options={{ headerShown: false, animation: 'slide_from_bottom', gestureEnabled: true }} />
        <Stack.Screen name="seed-create" options={{ headerShown: false, animation: 'slide_from_bottom', gestureEnabled: true }} />
        <Stack.Screen name="admin" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="privacy" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="terms" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="delete-account" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="support" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="blocked" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="chai-admin" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="local/[id]" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="local/edit" options={{ headerShown: false, animation: 'slide_from_bottom', gestureEnabled: true }} />
        <Stack.Screen name="local/inbox" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="claim/index" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="claim/[slug]" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="studio" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="go-live" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="create" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="live/[token]" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="watermark" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="welcome" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen name="apply-speaker" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="prayer" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="salah-tracker" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="qibla" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="quran" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="travel" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
        <Stack.Screen name="masjid-admin" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen name="manage" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen name="manage-handoff" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen name="screen" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen name="tv" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen name="event-device" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen name="link-tv" options={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: true }} />
      </Stack>
      {IS_MARKETPLACE_SITE || IS_DASHBOARD_SITE ? null : <PrayerBanner />}
      <TermsGate />
      <ToastHost />
      <SignInSheetHost />
      <WebUpdateBanner />
    </StripeProvider>
    </View>
  );
}

function PrayerAlerts() {
  usePrayerNotifications();
  usePrayerWidget();
  return null;
}

export default function RootLayout() {
  useOtaUpdates();
  // Vercel Web Analytics (web only): counts visitors and page views, follows in-app navigation. No cookies.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !/(^|\.)siqa\.us$/.test(window.location.hostname)) return;
    import('@vercel/analytics').then((m) => m.inject({ mode: 'production' })).catch(() => {});
  }, []);
  return (
    // Needed for gesture-handler gestures (tab swipe on the phone app).
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        <SearchProvider>
          <AppContent />
          {IS_MARKETPLACE_SITE ? null : <PrayerAlerts />}
        </SearchProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}