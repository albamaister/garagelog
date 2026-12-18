import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Pressable,
  TextInput,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import {
  Gauge,
  Check,
  Pencil,
  AlertTriangle,
  Clock,
  CheckCircle2,
} from 'lucide-react-native';
import { theme } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { ApiServiceAlert, AlertStatus, DistanceUnit } from '@/service/api';
import { formatPart, formatAlertSummary } from '@/utils/formatMaintenance';
import { AppModal } from './AppModal';

interface MaintenanceAlertsModalProps {
  visible: boolean;
  onClose: () => void;
}

const STATUS_STYLE: Record<AlertStatus, { fg: string; bar: string }> = {
  overdue: { fg: '#DC2626', bar: '#DC2626' },
  due_soon: { fg: '#D97706', bar: '#F59E0B' },
  ok: { fg: '#16A34A', bar: '#16A34A' },
  untracked: { fg: '#6B7280', bar: '#D1D5DB' },
};

export function MaintenanceAlertsModal({
  visible,
  onClose,
}: MaintenanceAlertsModalProps) {
  const {
    lang,
    selectedVehicle,
    distanceUnit,
    changeDistanceUnit,
    alerts,
    updateMileage,
    saveInterval,
  } = useApp();

  const [mileageInput, setMileageInput] = useState('');
  const [savingMileage, setSavingMileage] = useState(false);
  const [updatingUnit, setUpdatingUnit] = useState(false);
  const [editingPart, setEditingPart] = useState<string | null>(null);
  const [editDistance, setEditDistance] = useState('');
  const [editMonths, setEditMonths] = useState('');
  const [savingInterval, setSavingInterval] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (visible && selectedVehicle) {
      setMileageInput(String(selectedVehicle.mileage));
      setEditingPart(null);
      setErrorMsg(null);
    }
  }, [visible, selectedVehicle]);

  const handleSaveMileage = async () => {
    const cleaned = mileageInput.replace(/[^0-9]/g, '');
    const parsed = Number(cleaned);
    if (!cleaned || Number.isNaN(parsed)) {
      setErrorMsg(
        lang === 'es' ? 'Ingresa un odómetro válido.' : 'Enter a valid mileage.'
      );
      return;
    }

    setSavingMileage(true);
    setErrorMsg(null);
    try {
      await updateMileage(parsed);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'es'
            ? 'No se pudo actualizar el odómetro.'
            : 'Could not update mileage.'
      );
    } finally {
      setSavingMileage(false);
    }
  };

  const handleUnitChange = async (unit: DistanceUnit) => {
    if (unit === distanceUnit || updatingUnit) return;
    setUpdatingUnit(true);
    setErrorMsg(null);
    try {
      await changeDistanceUnit(unit);
      setEditingPart(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'es'
            ? 'No se pudo cambiar la unidad.'
            : 'Could not switch unit.'
      );
    } finally {
      setUpdatingUnit(false);
    }
  };

  const startEditing = (alert: ApiServiceAlert) => {
    setEditingPart(alert.part);
    setEditDistance(String(alert.mileageInterval));
    setEditMonths(String(alert.monthsInterval));
    setErrorMsg(null);
  };

  const handleSaveInterval = async (part: string) => {
    const distance = Number(editDistance.replace(/[^0-9]/g, ''));
    const months = Number(editMonths.replace(/[^0-9]/g, ''));
    if (!distance || distance <= 0 || !months || months <= 0) {
      setErrorMsg(
        lang === 'es'
          ? 'Distancia y meses deben ser mayores a 0.'
          : 'Distance and months must be greater than 0.'
      );
      return;
    }

    setSavingInterval(true);
    setErrorMsg(null);
    try {
      await saveInterval(part, distance, months);
      setEditingPart(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'es'
            ? 'No se pudo guardar el intervalo.'
            : 'Could not save interval.'
      );
    } finally {
      setSavingInterval(false);
    }
  };

  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      variant="sheet"
      title={lang === 'es' ? 'Plan de mantenimiento' : 'Maintenance schedule'}
    >
      {/* Quick odometer update and unit switcher */}
      <View style={styles.odometerBox}>
        <View style={styles.odometerHeaderRow}>
          <View style={styles.odometerLabelRow}>
            <Gauge color={theme.colors.primary[500]} size={18} strokeWidth={2} />
            <Text style={styles.odometerLabel}>
              {lang === 'es'
                ? `Odómetro actual (${distanceUnit})`
                : `Current odometer (${distanceUnit})`}
            </Text>
          </View>

          <View style={styles.unitToggle}>
            {(['mi', 'km'] as DistanceUnit[]).map(unitOption => {
              const active = distanceUnit === unitOption;
              return (
                <Pressable
                  key={unitOption}
                  style={[styles.unitOption, active && styles.unitOptionActive]}
                  onPress={() => handleUnitChange(unitOption)}
                  disabled={updatingUnit}
                >
                  <Text
                    style={[
                      styles.unitOptionText,
                      active && styles.unitOptionTextActive,
                    ]}
                  >
                    {unitOption}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.odometerRow}>
          <TextInput
            style={styles.odometerInput}
            value={mileageInput}
            onChangeText={setMileageInput}
            keyboardType="numeric"
            placeholder="50000"
            placeholderTextColor={theme.colors.gray400}
            editable={!updatingUnit}
          />
          <Pressable
            style={styles.odometerBtn}
            onPress={handleSaveMileage}
            disabled={savingMileage || updatingUnit}
          >
            {savingMileage || updatingUnit ? (
              <ActivityIndicator color={theme.colors.white} size="small" />
            ) : (
              <Text style={styles.odometerBtnText}>
                {lang === 'es' ? 'Actualizar' : 'Update'}
              </Text>
            )}
          </Pressable>
        </View>
      </View>

      {errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}

      {/* Service intervals and alerts list */}
      <ScrollView
        style={styles.list}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      >
        {alerts.map(alert => {
          const palette = STATUS_STYLE[alert.status];
          const isEditing = editingPart === alert.part;
          const clampedProgress = Math.min(100, Math.max(0, alert.progress));

          return (
            <View key={alert.intervalId} style={styles.alertCard}>
              <View style={styles.alertTopRow}>
                <View style={styles.alertTitleRow}>
                  {alert.status === 'overdue' ? (
                    <AlertTriangle
                      color={palette.fg}
                      size={16}
                      strokeWidth={2.2}
                    />
                  ) : alert.status === 'due_soon' ? (
                    <Clock color={palette.fg} size={16} strokeWidth={2.2} />
                  ) : (
                    <CheckCircle2
                      color={palette.fg}
                      size={16}
                      strokeWidth={2.2}
                    />
                  )}
                  <Text style={styles.alertPart}>
                    {formatPart(alert.part, lang)}
                  </Text>
                </View>
                <Pressable
                  onPress={() =>
                    isEditing ? setEditingPart(null) : startEditing(alert)
                  }
                  hitSlop={8}
                >
                  <Pencil color={theme.colors.gray400} size={15} strokeWidth={2} />
                </Pressable>
              </View>

              <Text style={[styles.alertSummary, { color: palette.fg }]}>
                {formatAlertSummary(alert, lang, distanceUnit)}
              </Text>

              {alert.status !== 'untracked' && (
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${clampedProgress}%`,
                        backgroundColor: palette.bar,
                      },
                    ]}
                  />
                </View>
              )}

              {isEditing && (
                <View style={styles.editRow}>
                  <View style={styles.editField}>
                    <Text style={styles.editLabel}>
                      {lang === 'es'
                        ? `Cada (${distanceUnit})`
                        : `Every (${distanceUnit})`}
                    </Text>
                    <TextInput
                      style={styles.editInput}
                      value={editDistance}
                      onChangeText={setEditDistance}
                      keyboardType="numeric"
                    />
                  </View>
                  <View style={styles.editField}>
                    <Text style={styles.editLabel}>
                      {lang === 'es' ? 'Cada (meses)' : 'Every (mos)'}
                    </Text>
                    <TextInput
                      style={styles.editInput}
                      value={editMonths}
                      onChangeText={setEditMonths}
                      keyboardType="numeric"
                    />
                  </View>
                  <Pressable
                    style={styles.editSaveBtn}
                    onPress={() => handleSaveInterval(alert.part)}
                    disabled={savingInterval}
                  >
                    {savingInterval ? (
                      <ActivityIndicator color={theme.colors.white} size="small" />
                    ) : (
                      <Check
                        color={theme.colors.white}
                        size={18}
                        strokeWidth={2.5}
                      />
                    )}
                  </Pressable>
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  odometerBox: {
    backgroundColor: theme.colors.background,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    marginBottom: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  odometerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
  },
  odometerLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  odometerLabel: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.gray600,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  unitToggle: {
    flexDirection: 'row',
    backgroundColor: theme.colors.gray200,
    borderRadius: theme.radius.full,
    padding: 2,
  },
  unitOption: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: theme.radius.full,
  },
  unitOptionActive: {
    backgroundColor: theme.colors.white,
    ...theme.shadows.sm,
  },
  unitOptionText: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.gray500,
    textTransform: 'uppercase',
  },
  unitOptionTextActive: {
    color: theme.colors.primary[500],
  },
  odometerRow: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  odometerInput: {
    flex: 1,
    backgroundColor: theme.colors.white,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.gray900,
  },
  odometerBtn: {
    backgroundColor: theme.colors.primary[500],
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  odometerBtnText: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.white,
  },
  errorText: {
    fontFamily: theme.typography.fontFamily.medium,
    fontSize: theme.typography.fontSize.xs,
    color: '#DC2626',
    marginBottom: theme.spacing.sm,
  },
  list: {
    flexGrow: 0,
    flexShrink: 1,
  },
  listContent: {
    gap: theme.spacing.sm,
    paddingBottom: theme.spacing.lg,
  },
  alertCard: {
    backgroundColor: theme.colors.background,
    borderRadius: theme.radius.md,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    gap: 6,
  },
  alertTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  alertTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  alertPart: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.gray900,
  },
  alertSummary: {
    fontFamily: theme.typography.fontFamily.medium,
    fontSize: theme.typography.fontSize.sm,
  },
  progressTrack: {
    height: 6,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.gray200,
    overflow: 'hidden',
    marginTop: 2,
  },
  progressFill: {
    height: '100%',
    borderRadius: theme.radius.full,
  },
  editRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.sm,
    paddingTop: theme.spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.gray200,
  },
  editField: {
    flex: 1,
    gap: 4,
  },
  editLabel: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.gray500,
  },
  editInput: {
    backgroundColor: theme.colors.white,
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 6,
    fontFamily: theme.typography.fontFamily.medium,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray900,
  },
  editSaveBtn: {
    width: 38,
    height: 36,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primary[500],
    justifyContent: 'center',
    alignItems: 'center',
  },
});