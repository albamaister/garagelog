import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  Pressable,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { Pencil, User } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { VehicleSelector } from '@/components/VehicleSelector';
import { LanguageToggle } from '@/components/LanguageToggle';
import { TierBadge } from '@/components/TierBadge';
import { MicButton } from '@/components/MicButton';
import { NextServiceCard } from '@/components/NextServiceCard';
import { MaintenanceAlertCard } from '@/components/MaintenanceAlertCard';
import { ListeningModal } from '@/components/ListeningModal';
import { MaintenanceAlertsModal } from '@/components/MaintenanceAlertsModal';
import { AccountModal } from '@/components/AccountModal';
import { VehicleFormModal } from '@/components/VehicleFormModal';
import { EmptyVehicles } from '@/components/EmptyVehicles';

export default function HomeScreen() {
  const {
    t,
    vehicles,
    vehiclesLoaded,
    selectedVehicle,
    distanceUnit,
    loadingRecords,
    refreshMaintenance,
  } = useApp();
  const [modalVisible, setModalVisible] = useState(false);
  const [alertsModalVisible, setAlertsModalVisible] = useState(false);
  const [accountVisible, setAccountVisible] = useState(false);
  const [createVisible, setCreateVisible] = useState(false);
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        bounces
        refreshControl={
          <RefreshControl
            refreshing={loadingRecords}
            onRefresh={refreshMaintenance}
            tintColor={theme.colors.primary[500]}
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          {vehicles.length > 0 ? (
            <VehicleSelector />
          ) : (
            <Text style={styles.brand}>GarageLog</Text>
          )}
          <View style={styles.headerActions}>
            <LanguageToggle />
            <TierBadge />
            <Pressable
              style={styles.profileButton}
              onPress={() => setAccountVisible(true)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t.account.accountTitle}
            >
              <User color={theme.colors.gray600} size={16} strokeWidth={2} />
            </Pressable>
          </View>
        </View>

        {!vehiclesLoaded && (
          <View style={styles.loadingWrap}>
            <ActivityIndicator color={theme.colors.primary[500]} size="large" />
          </View>
        )}

        {vehiclesLoaded && vehicles.length === 0 && (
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

      <AccountModal
        visible={accountVisible}
        onClose={() => setAccountVisible(false)}
      />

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
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.xxl + 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: theme.spacing.sm,
    flexWrap: 'wrap',
  },
  brand: {
    fontFamily: theme.typography.fontFamily.bold,
    fontSize: theme.typography.fontSize.xl,
    color: theme.colors.gray900,
    letterSpacing: -0.5,
  },
  profileButton: {
    width: 32,
    height: 32,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.gray100,
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingWrap: {
    paddingVertical: theme.spacing.xxl * 2,
    alignItems: 'center',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  mileageRow: {
    marginTop: theme.spacing.lg,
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
    paddingVertical: theme.spacing.xxl + 8,
    gap: theme.spacing.lg,
  },
  micLabel: {
    fontFamily: theme.typography.fontFamily.medium,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.gray500,
  },
  section: {
    marginTop: theme.spacing.md,
  },
});