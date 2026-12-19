import React, { useState } from 'react';
import { StyleSheet, View, Text, Pressable, ActivityIndicator, ScrollView } from 'react-native';
import { Crown, LogOut } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { Language } from '@/types';

const LANGUAGE_OPTIONS: { value: Language; label: string }[] = [
  { value: 'es', label: 'Español' },
  { value: 'en', label: 'English' },
];

export default function AccountScreen() {
  const { t, lang, setLang, user, tier, openPaywall, updateTier, logout } = useApp();
  const insets = useSafeAreaInsets();
  const [signingOut, setSigningOut] = useState(false);
  const [switchingTier, setSwitchingTier] = useState(false);

  const isPremium = tier === 'premium';

  // Development only: lets the Freemium locks be tested repeatedly
  const handleDevSwitchToFree = async () => {
    if (switchingTier) return;
    setSwitchingTier(true);
    try {
      await updateTier('free');
    } catch (error) {
      console.error('Dev tier switch failed:', error);
    } finally {
      setSwitchingTier(false);
    }
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
    } finally {
      // The screen is usually already unmounted by the auth guard; this is a safe no-op then
      setSigningOut(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.title}>{t.tabs.account}</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Account info */}
        <View style={styles.card}>
          <Text style={styles.label}>{t.account.signedInAs}</Text>
          <Text style={styles.value} numberOfLines={1}>
            {user?.email}
          </Text>

          <View style={styles.divider} />

          <Text style={styles.label}>{t.account.planLabel}</Text>
          <View style={styles.planRow}>
            <View style={[styles.planBadge, isPremium && styles.planBadgePremium]}>
              {isPremium && (
                <Crown color={theme.colors.accent[600]} size={13} strokeWidth={2.2} />
              )}
              <Text style={[styles.planText, isPremium && styles.planTextPremium]}>
                {isPremium ? t.account.premiumPlan : t.account.freePlan}
              </Text>
            </View>
            {!isPremium && (
              <Pressable onPress={() => openPaywall('upgrade')} hitSlop={8}>
                <Text style={styles.upgradeLink}>{t.home.upgradePremium}</Text>
              </Pressable>
            )}
          </View>
        </View>

        {/* Preferences */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t.account.preferences}</Text>
          <Text style={styles.label}>{t.account.language}</Text>
          <View style={styles.segmented}>
            {LANGUAGE_OPTIONS.map(option => {
              const active = option.value === lang;
              return (
                <Pressable
                  key={option.value}
                  style={[styles.segment, active && styles.segmentActive]}
                  onPress={() => setLang(option.value)}
                >
                  <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {__DEV__ && isPremium && (
          <Pressable
            style={[styles.devButton, switchingTier && styles.disabled]}
            onPress={handleDevSwitchToFree}
            disabled={switchingTier}
          >
            {switchingTier ? (
              <ActivityIndicator color={theme.colors.gray500} size="small" />
            ) : (
              <Text style={styles.devButtonText}>{t.account.devSwitchToFree}</Text>
            )}
          </Pressable>
        )}

        {/* Sign out */}
        <Pressable
          style={[styles.signOutButton, signingOut && styles.disabled]}
          onPress={handleSignOut}
          disabled={signingOut}
        >
          {signingOut ? (
            <ActivityIndicator color={theme.colors.white} size="small" />
          ) : (
            <>
              <LogOut color={theme.colors.white} size={18} strokeWidth={2.2} />
              <Text style={styles.signOutText}>{t.account.signOut}</Text>
            </>
          )}
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
  },
  title: {
    fontFamily: theme.typography.fontFamily.bold,
    fontSize: theme.typography.fontSize.xxl,
    color: theme.colors.gray900,
    letterSpacing: -0.5,
  },
  content: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.sm,
    paddingBottom: 110,
    gap: theme.spacing.md,
  },
  card: {
    padding: theme.spacing.md,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.white,
    gap: theme.spacing.xs + 2,
    ...theme.shadows.sm,
  },
  sectionTitle: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.gray900,
    marginBottom: theme.spacing.xs,
  },
  label: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.gray500,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  value: {
    fontFamily: theme.typography.fontFamily.medium,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.gray900,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: theme.colors.gray200,
    marginVertical: theme.spacing.sm,
  },
  planRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  planBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: theme.spacing.sm + 2,
    paddingVertical: 6,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.gray100,
    borderWidth: 1,
    borderColor: theme.colors.gray200,
  },
  planBadgePremium: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  planText: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.gray600,
  },
  planTextPremium: {
    color: theme.colors.accent[600],
  },
  upgradeLink: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.primary[500],
  },
  segmented: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.gray100,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: theme.spacing.sm + 2,
    borderRadius: theme.radius.sm,
  },
  segmentActive: {
    backgroundColor: theme.colors.white,
    ...theme.shadows.sm,
  },
  segmentText: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray500,
  },
  segmentTextActive: {
    color: theme.colors.primary[500],
  },
  devButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.sm + 2,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: theme.colors.gray300,
  },
  devButtonText: {
    fontFamily: theme.typography.fontFamily.medium,
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.gray500,
  },
  signOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.error,
    marginTop: theme.spacing.sm,
    ...theme.shadows.sm,
  },
  disabled: {
    opacity: 0.7,
  },
  signOutText: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.white,
  },
});
