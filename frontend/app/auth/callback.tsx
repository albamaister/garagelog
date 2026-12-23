import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { theme } from '@/constants/theme';
import { useApp } from '@/context/AppContext';

WebBrowser.maybeCompleteAuthSession();

// Landing route for garagelog://auth/callback; the session itself is created by signInWithOAuth
export default function AuthCallbackScreen() {
  const { isLoggedIn, authLoading } = useApp();
  const router = useRouter();

  useEffect(() => {
    // The auth guard in _layout owns the signed-in redirect
    if (authLoading || isLoggedIn) return;

    // Going back keeps the mounted login screen, with its spinner and error state
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/login');
    }
  }, [authLoading, isLoggedIn, router]);

  return (
    <View style={styles.container}>
      <ActivityIndicator color={theme.colors.primary[500]} size="large" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.background,
  },
});
