import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  Pressable,
  RefreshControl,
  ActivityIndicator,
  Alert,
  Linking,
} from 'react-native';
import { Bell, Pencil } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { VehicleSelector } from '@/components/VehicleSelector';
import { TierBadge } from '@/components/TierBadge';
import { MicButton } from '@/components/MicButton';
import { NextServiceCard } from '@/components/NextServiceCard';
import { MaintenanceAlertCard } from '@/components/MaintenanceAlertCard';
import { ListeningModal } from '@/components/ListeningModal';
import { MaintenanceAlertsModal } from '@/components/MaintenanceAlertsModal';
import { VehicleFormModal } from '@/components/VehicleFormModal';
import { EmptyVehicles } from '@/components/EmptyVehicles';
import { LoadErrorCard } from '@/components/LoadErrorCard';

export default function HomeScreen() {
  const {
    t,
    vehicles,
    vehiclesLoaded,
    vehiclesError,
    selectedVehicle,
    distanceUnit,
    loadingRecords,
    refreshMaintenance,
    records,
    notificationPrefs,
    softPromptDismissed,
    enableNotifications,
    dismissNotificationSoftPrompt,
    pendingAlertsModalRequest,
    consumeAlertsModalRequest,
  } = useApp();
  const [modalVisible, setModalVisible] = useState(false);
  const [alertsModalVisible, setAlertsModalVisible] = useState(false);
  const [createVisible, setCreateVisible] = useState(false);
  const [activatingNotifications, setActivatingNotifications] = useState(false);
  const insets = useSafeAreaInsets();

  // Notification taps request the alerts modal; consume the request so it opens only once
  useEffect(() => {
    if (pendingAlertsModalRequest === 0 || !selectedVehicle) return;
    consumeAlertsModalRequest();
    setAlertsModalVisible(true);
  }, [pendingAlertsModalRequest, selectedVehicle, consumeAlertsModalRequest]);

  const handleActivateNotifications = async () => {
    if (activatingNotifications) return;
    setActivatingNotifications(true);
    try {
      const result = await enableNotifications();
      // Once the OS stops prompting, only the system settings can turn notifications on
      if (!result.granted && !result.canAskAgain) {
        Alert.alert(t.home.softPrompt.blockedTitle, t.home.softPrompt.blockedMessage, [
          { text: t.home.softPrompt.cancel, style: 'cancel' },
          { text: t.home.softPrompt.openSettings, onPress: () => void Linking.openSettings() },
        ]);
      }
    } catch (error) {
      console.error('Failed to enable notifications:', error);
    } finally {
      setActivatingNotifications(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Pinned header: stays visible while the content below scrolls */}
      <View style={styles.header}>
        {vehicles.length > 0 ? (
          <VehicleSelector />
        ) : (
          <Text style={styles.brand}>GarageLog</Text>
        )}
        <TierBadge />
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        bounces
        refreshControl={
          <RefreshControl
            // The centered loader covers the initial load; avoid a second spinner on top
            refreshing={vehiclesLoaded && loadingRecords}
            onRefresh={refreshMaintenance}
            tintColor={theme.colors.primary[500]}
          />
        }
      >
        {!vehiclesLoaded && (
          <View style={styles.loadingWrap}>
            <ActivityIndicator color={theme.colors.primary[500]} size="large" />
          </View>
        )}

        {vehiclesLoaded && vehicles.length === 0 && vehiclesError && <LoadErrorCard />}

        {vehiclesLoaded && vehicles.length === 0 && !vehiclesError && (
          <EmptyVehicles
            subtitle={t.empty.noVehiclesSubtitle}
            onAdd={() => setCreateVisible(true)}
          />
        )}

        {vehiclesLoaded && vehicles.length > 0 && (
          <>
            {/* Vehicle odometer (tap to update odometer or view schedule) */}
            <Pressable
              style={styles.mileageRow}
              onPress={() => setAlertsModalVisible(true)}
              hitSlop={8}
            >
              <Text style={styles.mileageLabel}>{selectedVehicle?.model}</Text>
              <View style={styles.mileageValueRow}>
                <Text style={styles.mileageValue}>
                  {selectedVehicle?.mileage.toLocaleString()} {distanceUnit}
                </Text>
                <Pencil color={theme.colors.gray400} size={14} strokeWidth={2} />
              </View>
            </Pressable>

            {/* Center: Mic button */}
            <View style={styles.micSection}>
              <MicButton
                onPress={() => setModalVisible(true)}
                label={t.home.tapToRecord}
              />
              <Text style={styles.micLabel}>{t.home.tapToRecord}</Text>
            </View>

            {/* Next service card */}
            <Pressable
              style={styles.section}
              onPress={() => setAlertsModalVisible(true)}
            >
              <NextServiceCard />
            </Pressable>

            {/* Maintenance alert / affiliate */}
            <View style={styles.section}>
              <MaintenanceAlertCard />
            </View>

            {/* Soft prompt: offers reminders once the user has data worth tracking */}
            {!loadingRecords &&
              selectedVehicle &&
              records.length >= 1 &&
              !notificationPrefs.enabled &&
              !softPromptDismissed && (
                <View style={styles.promptCard}>
                  <View style={styles.promptHeader}>
                    <View style={styles.promptIcon}>
                      <Bell color={theme.colors.primary[500]} size={18} strokeWidth={2.2} />
                    </View>
                    <View style={styles.promptText}>
                      <Text style={styles.promptTitle}>{t.home.softPrompt.title}</Text>
                      <Text style={styles.promptDesc}>{t.home.softPrompt.description}</Text>
                    </View>
                  </View>
                  <View style={styles.promptActions}>
                    <Pressable
                      style={styles.promptSecondary}
                      onPress={dismissNotificationSoftPrompt}
                      hitSlop={6}
                    >
                      <Text style={styles.promptSecondaryText}>{t.home.softPrompt.notNow}</Text>
                    </Pressable>
                    <Pressable
                      style={[
                        styles.promptPrimary,
                        activatingNotifications && styles.disabled,
                      ]}
                      onPress={handleActivateNotifications}
                      disabled={activatingNotifications}
                    >
                      <Text style={styles.promptPrimaryText}>{t.home.softPrompt.activate}</Text>
                    </Pressable>
                  </View>
                </View>
              )}
          </>
        )}
      </ScrollView>

      {selectedVehicle && (
        <>
          <ListeningModal
            visible={modalVisible}
            onClose={() => setModalVisible(false)}
            onSave={() => setModalVisible(false)}
          />

          <MaintenanceAlertsModal
            visible={alertsModalVisible}
            onClose={() => setAlertsModalVisible(false)}
          />
        </>
      )}

      <VehicleFormModal
        visible={createVisible}
        mode="create"
        onClose={() => setCreateVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  scroll: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.xs,
    paddingBottom: theme.spacing.lg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: theme.spacing.sm,
    flexWrap: 'wrap',
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
  },
  brand: {
    fontFamily: theme.typography.fontFamily.bold,
    fontSize: theme.typography.fontSize.xl,
    color: theme.colors.gray900,
    letterSpacing: -0.5,
  },
  loadingWrap: {
    paddingVertical: theme.spacing.xxl * 2,
    alignItems: 'center',
  },
  mileageRow: {
    marginTop: theme.spacing.md,
    alignItems: 'center',
    gap: 2,
  },
  mileageLabel: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray500,
  },
  mileageValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mileageValue: {
    fontFamily: theme.typography.fontFamily.bold,
    fontSize: theme.typography.fontSize.xl,
    color: theme.colors.gray900,
  },
  micSection: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: theme.spacing.xl,
    paddingBottom: theme.spacing.md,
    gap: theme.spacing.xl,
  },
  micLabel: {
    fontFamily: theme.typography.fontFamily.medium,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.gray500,
  },
  section: {
    marginTop: theme.spacing.md,
  },
  promptCard: {
    marginTop: theme.spacing.md,
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.white,
    borderWidth: 1,
    borderColor: theme.colors.primary[100],
    ...theme.shadows.sm,
  },
  promptHeader: {
    flexDirection: 'row',
    gap: theme.spacing.sm + 2,
  },
  promptIcon: {
    width: 36,
    height: 36,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primary[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  promptText: {
    flex: 1,
    gap: 2,
  },
  promptTitle: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray900,
  },
  promptDesc: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.gray600,
  },
  promptActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  promptSecondary: {
    paddingHorizontal: theme.spacing.sm + 2,
    paddingVertical: theme.spacing.xs + 2,
    borderRadius: theme.radius.md,
  },
  promptSecondaryText: {
    fontFamily: theme.typography.fontFamily.medium,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray500,
  },
  promptPrimary: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs + 2,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primary[500],
  },
  promptPrimaryText: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.white,
  },
  disabled: {
    opacity: 0.7,
  },
});