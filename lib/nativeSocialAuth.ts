// Apple / Google sign-in inside the iPhone and Android apps.
//
// Apple (iOS): the native Sign in with Apple sheet; its identity token is
// exchanged with Supabase (the Apple provider lists com.solostack.siqa as a
// client ID).
// Google (and Apple on Android): Supabase's OAuth page in an in-app browser
// session that returns to siqa://auth-callback, where we pick up the session.

import { Platform } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from './supabase';

export const NATIVE_REDIRECT = 'siqa://auth-callback';

/** Returns true if signed in, false if the person cancelled. Throws on errors. */
export async function nativeSignIn(provider: 'apple' | 'google'): Promise<boolean> {
  if (provider === 'apple' && Platform.OS === 'ios') {
    try {
      const cred = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!cred.identityToken) throw new Error('Apple did not return a sign-in token.');
      const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: cred.identityToken });
      if (error) throw error;
      // Apple only shares the name on the first sign-in; keep it.
      const name = [cred.fullName?.givenName, cred.fullName?.familyName].filter(Boolean).join(' ').trim();
      if (name) await supabase.auth.updateUser({ data: { full_name: name } }).catch(() => {});
      return true;
    } catch (e: any) {
      if (e?.code === 'ERR_REQUEST_CANCELED') return false;
      throw e;
    }
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: NATIVE_REDIRECT,
      skipBrowserRedirect: true,
      ...(provider === 'google' ? { queryParams: { prompt: 'select_account' } } : {}),
    },
  });
  if (error) throw error;
  if (!data?.url) throw new Error('Could not start sign-in.');

  const res = await WebBrowser.openAuthSessionAsync(data.url, NATIVE_REDIRECT);
  if (res.type !== 'success' || !res.url) return false;
  await completeFromUrl(res.url);
  return true;
}

/** Finish sign-in from a siqa://auth-callback URL (code or tokens). */
export async function completeFromUrl(url: string) {
  const [, rest = ''] = url.split('?');
  const [query = '', hashFromQuery = ''] = rest.split('#');
  const hash = url.includes('#') ? url.slice(url.indexOf('#') + 1) : hashFromQuery;
  const q = new URLSearchParams(query);
  const h = new URLSearchParams(hash);
  const errMsg = q.get('error_description') || h.get('error_description');
  if (errMsg) throw new Error(errMsg.replace(/\+/g, ' '));
  const code = q.get('code');
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
    return;
  }
  const access_token = h.get('access_token');
  const refresh_token = h.get('refresh_token');
  if (access_token && refresh_token) {
    const { error } = await supabase.auth.setSession({ access_token, refresh_token });
    if (error) throw error;
    return;
  }
  throw new Error('Sign-in did not finish. Please try again.');
}
