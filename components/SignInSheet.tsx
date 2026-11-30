// One sign-in prompt for the whole app. Call askToSignIn('follow speakers')
// at the moment someone tries something that needs an account; the sheet
// says what they were doing, offers Apple/Google (web) and email, and brings
// them back to the same page afterwards.
//
// Mounted once in app/_layout.tsx (<SignInSheetHost />).

import React, { useEffect, useState } from 'react';
import { Modal, View, Text, Pressable, Platform, StyleSheet } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { useDS, type, radius, space } from '../lib/ds';
import { Button } from './ui';
import { SocialSignIn, SOCIAL_SIGN_IN_ENABLED } from './SocialSignIn';

type State = { open: boolean; action: string };
let state: State = { open: false, action: '' };
const listeners = new Set<(s: State) => void>();
function set(next: State) { state = next; listeners.forEach((l) => l(state)); }

/** Show the sign-in sheet. `action` finishes "Sign in to …", e.g. "follow speakers". */
export function askToSignIn(action = 'continue') {
  set({ open: true, action });
}

/**
 * Resolves to the signed-in user id, or shows the sheet and resolves to null.
 *   const me = await requireSignIn('save items'); if (!me) return;
 */
export async function requireSignIn(action?: string): Promise<string | null> {
  const { data: { session } } = await supabase.auth.getSession();
  if (session?.user) return session.user.id;
  askToSignIn(action);
  return null;
}

/** True while the sheet is up (e.g. to pause video behind it). */
export function useSignInSheetOpen(): boolean {
  const [open, setOpen] = useState(state.open);
  useEffect(() => {
    const l = (s: State) => setOpen(s.open);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  return open;
}

function currentPath(pathname: string): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return window.location.pathname + window.location.search;
  return pathname || '/';
}

export function SignInSheetHost() {
  const [s, setS] = useState<State>(state);
  const { c } = useDS();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  useEffect(() => {
    const l = (n: State) => setS(n);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  // Close if they sign in some other way while it's up.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((e) => { if (e === 'SIGNED_IN' && state.open) set({ ...state, open: false }); });
    return () => data.subscription.unsubscribe();
  }, []);

  const close = () => set({ ...state, open: false });
  const next = currentPath(pathname);
  const goEmail = (mode?: 'signup') => {
    close();
    router.push({ pathname: '/(auth)/sign-in', params: { ...(mode ? { mode } : {}), next } } as any);
  };

  return (
    <Modal visible={s.open} transparent animationType="slide" onRequestClose={close}>
      <View style={st.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close" />
        <View style={[st.sheet, { backgroundColor: c.surface, paddingBottom: space[5] + insets.bottom }]}>
          <View style={[st.handle, { backgroundColor: c.surfaceStrong }]} />
          <Text style={[type.title2, { color: c.ink }]}>Sign in to {s.action}</Text>
          <Text style={[type.callout, { color: c.ink2 }]}>
            A free Siqa account lets you follow speakers, save Gems, vote in Chai and support Seeds.
          </Text>
          <View style={{ gap: 10, marginTop: space[2] }}>
            {SOCIAL_SIGN_IN_ENABLED && <SocialSignIn next={next} />}
            <Button label={SOCIAL_SIGN_IN_ENABLED ? 'Continue with email' : 'Sign in'} variant={SOCIAL_SIGN_IN_ENABLED ? 'secondary' : 'primary'} onPress={() => goEmail()} />
            {!SOCIAL_SIGN_IN_ENABLED && <Button label="Create account" variant="secondary" onPress={() => goEmail('signup')} />}
            <Button label="Not now" variant="ghost" size="md" onPress={close} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, padding: space[5], gap: space[2], width: '100%', maxWidth: 520, alignSelf: 'center' },
  handle: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: space[2] },
});

