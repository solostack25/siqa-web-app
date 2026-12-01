// Landing route for siqa://auth-callback (Android can open the app here after
// Google sign-in). Finishes the sign-in if the URL carries it, then goes home.
import { useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { completeFromUrl } from '../lib/nativeSocialAuth';

export default function AuthCallback() {
  const url = Linking.useURL();
  useEffect(() => {
    (async () => {
      if (url && url.includes('auth-callback')) await completeFromUrl(url).catch(() => {});
      router.replace('/');
    })();
  }, [url]);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator />
    </View>
  );
}
