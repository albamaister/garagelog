import { useEffect, useRef } from 'react';
import { Stack, useRouter, useSegments, useRootNavigationState } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { useFrameworkReady } from '@/hooks/useFrameworkReady';
import { AppProvider, useApp } from '@/context/AppContext';

SplashScreen.preventAutoHideAsync();

// Only mounted once the fonts are loaded (see RootLayout), so auth is the last gate
function AppNavigator() {
  const { isLoggedIn, authLoading } = useApp();
  const router = useRouter();
  const segments = useSegments();
  const rootNavigationState = useRootNavigationState();

  const ready = !authLoading;
  const onLogin = (segments[0] as string | undefined) === 'login';

  const navigationReady = Boolean(rootNavigationState?.key);
  // The visible route must already match the auth state before the splash goes away,
  // otherwise /login or /(tabs) flashes for a frame before the redirect lands
  const routeMatchesAuth = isLoggedIn ? !onLogin : onLogin;

  // The splash only needs to go away once, on the initial boot
  const splashHiddenRef = useRef(false);

  useEffect(() => {
    if (splashHiddenRef.current) return;
    if (ready && navigationReady && routeMatchesAuth) {
      splashHiddenRef.current = true;
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [ready, navigationReady, routeMatchesAuth]);

  useEffect(() => {
    if (!ready || !navigationReady) return;

    if (!isLoggedIn && !onLogin) {
      router.replace('/login');
    } else if (isLoggedIn && onLogin) {
      router.replace('/(tabs)');
    }
  }, [ready, isLoggedIn, onLogin, navigationReady]);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="login" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="+not-found" />
    </Stack>
  );
}

export default function RootLayout() {
  useFrameworkReady();

  const [fontsLoaded, fontError] = useFonts({
    'Inter-Regular': Inter_400Regular,
    'Inter-Medium': Inter_500Medium,
    'Inter-SemiBold': Inter_600SemiBold,
    'Inter-Bold': Inter_700Bold,
  });

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <AppProvider>
      <AppNavigator />
      <StatusBar style="dark" />
    </AppProvider>
  );
}
