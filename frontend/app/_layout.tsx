import { useEffect, useRef, useState } from 'react';
import { Stack, useRouter, useSegments, useRootNavigationState } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { useFrameworkReady } from '@/hooks/useFrameworkReady';
import { AppProvider, useApp } from '@/context/AppContext';
import { configureNotifications, isGarageLogNotification } from '@/service/notifications';

SplashScreen.preventAutoHideAsync();
configureNotifications();

// Only mounted once the fonts are loaded (see RootLayout), so auth is the last gate
function AppNavigator() {
  const {
    isLoggedIn,
    authLoading,
    vehicles,
    vehiclesLoaded,
    selectVehicle,
    requestAlertsModal,
  } = useApp();
  const router = useRouter();
  const segments = useSegments();
  const rootNavigationState = useRootNavigationState();
  const [pendingTap, setPendingTap] = useState<{ vehicleId: string | null } | null>(null);
  // Guards against handling the same tap twice (listener + getLastNotificationResponseAsync)
  const handledResponseRef = useRef<string | null>(null);

  const ready = !authLoading;
  const rootSegment = segments[0] as string | undefined;
  // Routes reachable without a session: login and the OAuth deep-link callback
  const onAuthRoute = rootSegment === 'login' || rootSegment === 'auth';

  const navigationReady = Boolean(rootNavigationState?.key);
  // The visible route must already match the auth state before the splash goes away,
  // otherwise /login or /(tabs) flashes for a frame before the redirect lands
  const routeMatchesAuth = isLoggedIn ? !onAuthRoute : onAuthRoute;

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

    if (!isLoggedIn && !onAuthRoute) {
      router.replace('/login');
    } else if (isLoggedIn && onAuthRoute) {
      router.replace('/(tabs)');
    }
  }, [ready, isLoggedIn, onAuthRoute, navigationReady]);

  // Records a GarageLog notification tap; it is applied once the user can act on it
  useEffect(() => {
    const handleResponse = (response: Notifications.NotificationResponse) => {
      const { request } = response.notification;
      if (!isGarageLogNotification(request.identifier)) return;

      const responseKey = `${request.identifier}:${response.notification.date}`;
      if (handledResponseRef.current === responseKey) return;
      handledResponseRef.current = responseKey;

      const vehicleId = request.content.data?.vehicleId;
      setPendingTap({ vehicleId: typeof vehicleId === 'string' ? vehicleId : null });
    };

    const subscription = Notifications.addNotificationResponseReceivedListener(handleResponse);
    // Covers the tap that cold-started the app, before the listener was attached
    Notifications.getLastNotificationResponseAsync()
      .then(response => {
        if (response) handleResponse(response);
      })
      .catch(() => {});

    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!pendingTap || !isLoggedIn || !vehiclesLoaded) return;
    setPendingTap(null);

    const { vehicleId } = pendingTap;
    if (vehicleId && vehicles.some(v => v.id === vehicleId)) {
      selectVehicle(vehicleId);
    }
    requestAlertsModal();
    if ((segments[0] as string | undefined) !== '(tabs)') {
      router.navigate('/(tabs)');
    }
  }, [pendingTap, isLoggedIn, vehiclesLoaded, vehicles, selectVehicle, requestAlertsModal, segments, router]);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="login" />
      <Stack.Screen name="auth/callback" options={{ animation: 'none' }} />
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
