import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Pressable,
  TextInput,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { theme } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { DistanceUnit, UnauthorizedError, VehicleLimitError } from '@/service/api';
import { Vehicle } from '@/types';
import { AppModal } from './AppModal';

interface VehicleFormModalProps {
  visible: boolean;
  mode: 'create' | 'edit';
  vehicle?: Vehicle | null;
  onClose: () => void;
}

const MIN_YEAR = 1900;
const DISTANCE_UNITS: DistanceUnit[] = ['mi', 'km'];

type FieldErrors = Partial<Record<'make' | 'model' | 'year' | 'mileage', string>>;

export function VehicleFormModal({
  visible,
  mode,
  vehicle,
  onClose,
}: VehicleFormModalProps) {
  const { t, addVehicle, editVehicle, openPaywall } = useApp();
  const isEdit = mode === 'edit';

  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState('');
  const [mileage, setMileage] = useState('');
  const [unit, setUnit] = useState<DistanceUnit>('mi');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Fresh values every time the modal opens
  useEffect(() => {
    if (!visible) return;
    setMake(isEdit ? (vehicle?.make ?? '') : '');
    setModel(isEdit ? (vehicle?.modelName ?? '') : '');
    setYear(isEdit && vehicle ? String(vehicle.year) : '');
    setMileage('');
    setUnit('mi');
    setErrors({});
    setFormError(null);
    setSaving(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, mode, vehicle?.id]);

  const maxYear = new Date().getFullYear() + 2;

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};

    if (!make.trim()) next.make = t.vehicleForm.errorMake;
    if (!model.trim()) next.model = t.vehicleForm.errorModel;

    const parsedYear = Number(year);
    if (
      !year ||
      !Number.isInteger(parsedYear) ||
      parsedYear < MIN_YEAR ||
      parsedYear > maxYear
    ) {
      next.year = t.vehicleForm.errorYear
        .replace('{min}', String(MIN_YEAR))
        .replace('{max}', String(maxYear));
    }

    if (!isEdit) {
      const parsedMileage = Number(mileage);
      if (!mileage || !Number.isInteger(parsedMileage) || parsedMileage < 0) {
        next.mileage = t.vehicleForm.errorMileage;
      }
    }

    return next;
  };

  const handleSubmit = async () => {
    if (saving) return;

    const found = validate();
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    try {
      if (isEdit) {
        if (!vehicle) return;
        await editVehicle(vehicle.id, {
          make: make.trim(),
          model: model.trim(),
          year: Number(year),
        });
      } else {
        await addVehicle({
          make: make.trim(),
          model: model.trim(),
          year: Number(year),
          currentMileage: Number(mileage),
          distanceUnit: unit,
        });
      }
      onClose();
    } catch (error) {
      if (error instanceof VehicleLimitError) {
        // Server-side fallback: the plan limit was hit, so close the form and show the paywall
        onClose();
        openPaywall('vehicles');
        return;
      }
      if (error instanceof UnauthorizedError) {
        // The context is already signing out; the auth guard takes over
        onClose();
        return;
      }
      console.error('Failed to save vehicle:', error);
      setFormError(t.vehicleForm.errorSave);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      variant="sheet"
      title={isEdit ? t.vehicleForm.editTitle : t.vehicleForm.addTitle}
      disableClose={saving}
    >
      <ScrollView
        style={styles.scrollView}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.form}
      >
        <Field
          label={t.vehicleForm.makeLabel}
          error={errors.make}
          inputProps={{
            value: make,
            onChangeText: setMake,
            placeholder: t.vehicleForm.makePlaceholder,
            autoCapitalize: 'words',
            returnKeyType: 'next',
            editable: !saving,
          }}
        />
        <Field
          label={t.vehicleForm.modelLabel}
          error={errors.model}
          inputProps={{
            value: model,
            onChangeText: setModel,
            placeholder: t.vehicleForm.modelPlaceholder,
            autoCapitalize: 'words',
            returnKeyType: 'next',
            editable: !saving,
          }}
        />
        <Field
          label={t.vehicleForm.yearLabel}
          error={errors.year}
          inputProps={{
            value: year,
            onChangeText: text => setYear(text.replace(/[^0-9]/g, '')),
            placeholder: t.vehicleForm.yearPlaceholder,
            keyboardType: 'number-pad',
            maxLength: 4,
            editable: !saving,
          }}
        />

        {isEdit ? (
          <Text style={styles.hint}>{t.vehicleForm.editUnitHint}</Text>
        ) : (
          <>
            <Field
              label={t.vehicleForm.mileageLabel}
              error={errors.mileage}
              inputProps={{
                value: mileage,
                onChangeText: text => setMileage(text.replace(/[^0-9]/g, '')),
                placeholder: t.vehicleForm.mileagePlaceholder,
                keyboardType: 'number-pad',
                editable: !saving,
              }}
            />

            <View style={styles.field}>
              <Text style={styles.label}>{t.vehicleForm.unitLabel}</Text>
              <View style={styles.segmented}>
                {DISTANCE_UNITS.map(option => {
                  const active = option === unit;
                  return (
                    <Pressable
                      key={option}
                      style={[styles.segment, active && styles.segmentActive]}
                      onPress={() => setUnit(option)}
                      disabled={saving}
                    >
                      <Text
                        style={[styles.segmentText, active && styles.segmentTextActive]}
                      >
                        {option}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </>
        )}

        {formError && <Text style={styles.errorText}>{formError}</Text>}

        <Pressable
          style={[styles.submitButton, saving && styles.submitDisabled]}
          onPress={handleSubmit}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color={theme.colors.white} size="small" />
          ) : (
            <Text style={styles.submitText}>
              {isEdit ? t.vehicleForm.saveButton : t.vehicleForm.createButton}
            </Text>
          )}
        </Pressable>
      </ScrollView>
    </AppModal>
  );
}

function Field({
  label,
  error,
  inputProps,
}: {
  label: string;
  error?: string;
  inputProps: React.ComponentProps<typeof TextInput>;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, error ? styles.inputError : null]}
        placeholderTextColor={theme.colors.gray400}
        autoCorrect={false}
        {...inputProps}
      />
      {error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  scrollView: {
    flexGrow: 0,
    flexShrink: 1,
  },
  form: {
    gap: theme.spacing.md,
    paddingBottom: theme.spacing.md,
  },
  field: {
    gap: theme.spacing.xs + 2,
  },
  label: {
    fontFamily: theme.typography.fontFamily.medium,
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.gray500,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  input: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radius.md,
    borderWidth: 1.5,
    borderColor: theme.colors.gray200,
    backgroundColor: theme.colors.background,
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.gray900,
  },
  inputError: {
    borderColor: theme.colors.error,
  },
  errorText: {
    fontFamily: theme.typography.fontFamily.medium,
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.error,
  },
  hint: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray500,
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
  submitButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primary[500],
    marginTop: theme.spacing.sm,
  },
  submitDisabled: {
    opacity: 0.7,
  },
  submitText: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.white,
  },
});
