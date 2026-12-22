import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Pressable,
  ActivityIndicator,
  ScrollView,
  Switch,
  Linking,
  Alert,
} from 'react-native';
import { Crown, LogOut } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { Language } from '@/types';
import {
  NotificationPrefs,
  getScheduledGarageLogNotifications,
  getTriggerTime,
  requestNotificationPermission,
  scheduleTestNotification,
} from '@/service/notifications';

const LANGUAGE_OPTIONS: { value: Language; label: string }[] = [
  { value: 'es', label: 'Español' },
  { value: 'en', label: 'English' },
];

const INTERVAL_OPTIONS: NotificationPrefs['odometerIntervalDays'][] = [0, 14, 30];
const DEV_LIST_LIMIT = 5;

export default function AccountScreen() {
  const {
    t,
    lang,
    setLang,
    user,
    tier,
    openPaywall,
    updateTier,
    logout,
    selectedVehicleId,
    notificationPrefs,
    notificationPermission,
    enableNotifications,
    updateNotificationPrefs,
    refreshNotificationPermission,
  } = useApp();
  const insets = useSafeAreaInsets();
  const [signingOut, setSigningOut] = useState(false);
  const [switchingTier, setSwitchingTier] = useState(false);
  const [scheduledCount, setScheduledCount] = useState(0);

  const isPremium = tier === 'premium';
  const notificationsBlocked = notificationPrefs.enabled && !notificationPermission.granted;

  // Development only: keeps the "View scheduled (N)" label in sync with the OS queue
  useEffect(() => {
    if (!__DEV__) return;
    getScheduledGarageLogNotifications()
      .then(list => setScheduledCount(list.length))
      .catch(() => {});
  }, [notificationPrefs, lang]);

  const handleToggleNotifications = async (value: boolean) => {
    try {
      if (value) {
        // A blocked permission shows the inline notice with the Open Settings button
        await enableNotifications();
      } else {
        await updateNotificationPrefs({ enabled: false });
      }
    } catch (error) {
      console.error('Failed to update notifications:', error);
    }
  };

  // Development only: ensures permission, then fires a notification in 5 seconds
  const handleTestNotification = async () => {
    try {
      const permission = await requestNotificationPermission();
      await refreshNotificationPermission();
      if (!permission.granted) {
        Alert.alert(t.home.softPrompt.blockedTitle, t.home.softPrompt.blockedMessage);
        return;
      }
      await scheduleTestNotification(lang, selectedVehicleId || undefined);
      Alert.alert(t.account.notifications.devTest, t.account.notifications.testSent);
    } catch (error) {
      console.error('Test notification failed:', error);
    }
  };

  // Development only: lists the total and the next scheduled GarageLog reminders
  const handleViewScheduled = async () => {
    try {
      const list = await getScheduledGarageLogNotifications();
      setScheduledCount(list.length);
      const title = t.account.notifications.scheduledCount.replace('{count}', String(list.length));
      const message =
        list.length === 0
          ? t.account.notifications.scheduledEmpty
          : list
              .slice(0, DEV_LIST_LIMIT)
              .map(request => {
                const date = new Date(getTriggerTime(request.trigger));
                return `${date.toLocaleString(lang)}\n${request.content.title ?? ''}: ${request.content.body ?? ''}`;
              })
              .join('\n\n');
      Alert.alert(title, message);
    } catch (error) {
      console.error('Failed to read scheduled notifications:', error);
    }
  };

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

        {/* Reminders */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t.account.notifications.title}</Text>
          <View style={styles.switchRow}>
            <Text style={styles.value}>{t.account.notifications.enable}</Text>
            <Switch
              value={notificationPrefs.enabled}
              onValueChange={handleToggleNotifications}
              trackColor={{ true: theme.colors.primary[500] }}
            />
          </View>

          {notificationsBlocked && (
            <View style={styles.blockedRow}>
              <Text style={styles.blockedText}>{t.account.notifications.permissionBlocked}</Text>
              <Pressable onPress={() => Linking.openSettings()} hitSlop={8}>
                <Text style={styles.upgradeLink}>{t.account.notifications.openSettings}</Text>
              </Pressable>
            </View>
          )}

          {notificationPrefs.enabled && (
            <>
              <View style={styles.divider} />

              <Text style={styles.label}>{t.account.notifications.odometerReminder}</Text>
              <View style={styles.segmented}>
                {INTERVAL_OPTIONS.map(option => {
                  const active = option === notificationPrefs.odometerIntervalDays;
                  return (
                    <Pressable
                      key={option}
                      style={[styles.segment, active && styles.segmentActive]}
                      onPress={() => updateNotificationPrefs({ odometerIntervalDays: option })}
                    >
                      <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                        {option === 0
                          ? t.account.notifications.intervalOff
                          : t.account.notifications.intervalDays.replace('{days}', String(option))}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.switchRow}>
                <View style={styles.switchText}>
                  <Text style={styles.value}>{t.account.notifications.preventiveAlerts}</Text>
                  <Text style={styles.hint}>{t.account.notifications.preventiveAlertsHint}</Text>
                </View>
                <Switch
                  value={notificationPrefs.preventiveAlertsEnabled}
                  onValueChange={value => updateNotificationPrefs({ preventiveAlertsEnabled: value })}
                  trackColor={{ true: theme.colors.primary[500] }}
                />
              </View>
            </>
          )}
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

        {__DEV__ && (
          <>
            <Pressable style={styles.devButton} onPress={handleTestNotification}>
              <Text style={styles.devButtonText}>{t.account.notifications.devTest}</Text>
            </Pressable>
            <Pressable style={styles.devButton} onPress={handleViewScheduled}>
              <Text style={styles.devButtonText}>
                {t.account.notifications.devView.replace('{count}', String(scheduledCount))}
              </Text>
            </Pressable>
          </>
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
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
  },
  switchText: {
    flex: 1,
    gap: 2,
  },
  hint: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.gray500,
  },
  blockedRow: {
    gap: theme.spacing.xs,
  },
  blockedText: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.gray600,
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
