import { StyleSheet } from 'react-native';
import { Tabs } from 'expo-router';
import { Home, Clock, User } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { PaywallModal } from '@/components/PaywallModal';

export default function TabLayout() {
  const { t } = useApp();
  const insets = useSafeAreaInsets();

  return (
    <>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: theme.colors.primary[500],
          tabBarInactiveTintColor: theme.colors.gray400,
          tabBarStyle: {
            backgroundColor: theme.colors.white,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: theme.colors.gray200,
            height: 68 + insets.bottom,
            paddingBottom: 14 + insets.bottom,
            paddingTop: 8,
          },
          tabBarLabelStyle: {
            fontFamily: theme.typography.fontFamily.medium,
            fontSize: 11,
            marginTop: 2,
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: t.tabs.home,
            tabBarIcon: ({ size, color }) => (
              <Home size={size} color={color} strokeWidth={2} />
            ),
          }}
        />
        <Tabs.Screen
          name="history"
          options={{
            title: t.tabs.history,
            tabBarIcon: ({ size, color }) => (
              <Clock size={size} color={color} strokeWidth={2} />
            ),
          }}
        />
        <Tabs.Screen
          name="account"
          options={{
            title: t.tabs.account,
            tabBarIcon: ({ size, color }) => (
              <User size={size} color={color} strokeWidth={2} />
            ),
          }}
        />
      </Tabs>
      {/* Single paywall instance: any tab opens it through openPaywall(reason) */}
      <PaywallModal />
    </>
  );
}
