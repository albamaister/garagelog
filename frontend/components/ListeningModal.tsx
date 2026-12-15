import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Pressable,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { Check, Wrench, Package, Gauge } from 'lucide-react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { theme } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { parseMaintenanceText, saveMaintenanceRecord } from '@/service/api';
import { formatAction, formatPart } from '@/utils/formatMaintenance';
import { AppModal } from './AppModal';
import { VoiceWave } from './VoiceWave';

interface ListeningModalProps {
  visible: boolean;
  onClose: () => void;
  onSave: () => void;
}

type Phase = 'input' | 'processing' | 'recognized';

export function ListeningModal({
  visible,
  onClose,
  onSave,
}: ListeningModalProps) {
  const { t, lang, selectedVehicle, distanceUnit, refreshMaintenance } = useApp();

  const [phase, setPhase] = useState<Phase>('input');
  const [rawText, setRawText] = useState('');

  // Display values localized to the active UI language
  const [action, setAction] = useState('');
  const [part, setPart] = useState('');
  const [mileage, setMileage] = useState('');

  // Original canonical keys returned by Gemini
  const [canonicalAction, setCanonicalAction] = useState('');
  const [canonicalPart, setCanonicalPart] = useState('');

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setPhase('input');
      setRawText('');
      setAction('');
      setPart('');
      setMileage('');
      setCanonicalAction('');
      setCanonicalPart('');
      setSaving(false);
      setErrorMsg(null);
    }
  }, [visible]);

  const handleAnalyze = async () => {
    const trimmed = rawText.trim();
    if (!trimmed) {
      setErrorMsg(
        lang === 'es'
          ? 'Escribe o dicta un mantenimiento primero.'
          : 'Please enter a maintenance note first.'
      );
      return;
    }

    setErrorMsg(null);
    setPhase('processing');

    try {
      const parsed = await parseMaintenanceText(trimmed);
      const rawAction = parsed.action ?? '';
      const rawPart = parsed.part ?? '';

      setCanonicalAction(rawAction);
      setCanonicalPart(rawPart);
      setAction(formatAction(rawAction, lang));
      setPart(formatPart(rawPart, lang));

      const fallbackMileage =
        parsed.mileage !== null && parsed.mileage !== undefined
          ? String(parsed.mileage)
          : selectedVehicle
            ? String(selectedVehicle.mileage)
            : '';
      setMileage(fallbackMileage);
      setPhase('recognized');
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : lang === 'es'
            ? 'No se pudo conectar con la IA.'
            : 'Could not reach the AI service.'
      );
      setPhase('input');
    }
  };

  const handleConfirmSave = async () => {
    if (!action.trim() || !part.trim()) {
      setErrorMsg(
        lang === 'es'
          ? 'Acción y pieza son obligatorios.'
          : 'Action and part are required.'
      );
      return;
    }

    setSaving(true);
    setErrorMsg(null);

    try {
      const cleanedMileage = mileage.replace(/[^0-9]/g, '');
      const parsedMileage = cleanedMileage ? Number(cleanedMileage) : null;

      // Preserve canonical keys when the user did not manually edit the localized label
      const actionToSave =
        canonicalAction && action.trim() === formatAction(canonicalAction, lang)
          ? canonicalAction
          : action.trim();

      const partToSave =
        canonicalPart && part.trim() === formatPart(canonicalPart, lang)
          ? canonicalPart
          : part.trim();

      await saveMaintenanceRecord({
        action: actionToSave,
        part: partToSave,
        mileage: parsedMileage,
      });

      await refreshMaintenance();
      onSave();
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : lang === 'es'
            ? 'No se pudo guardar el registro.'
            : 'Could not save the record.'
      );
    } finally {
      setSaving(false);
    }
  };

  const modalTitle =
    phase === 'input'
      ? lang === 'es'
        ? 'Registrar mantenimiento'
        : 'Log maintenance'
      : phase === 'recognized'
        ? t.listening.recognized
        : undefined;

  const placeholderText =
    lang === 'es'
      ? distanceUnit === 'km'
        ? 'Ej: Cambié el aceite de motor a los 82000 km'
        : 'Ej: Cambié el aceite de motor a las 51000 millas'
      : distanceUnit === 'km'
        ? 'Ex: Changed engine oil at 82000 km'
        : 'Ex: Changed engine oil at 51000 miles';

  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      variant={phase === 'processing' ? 'bare' : 'center'}
      title={modalTitle}
      disableClose={saving || phase === 'processing'}
    >
      {phase === 'processing' && (
        <Animated.View
          style={styles.listeningContainer}
          entering={FadeIn.duration(250)}
        >
          <Text style={styles.listeningText}>
            {lang === 'es' ? 'Analizando con IA...' : 'Analyzing with AI...'}
          </Text>
          <VoiceWave />
        </Animated.View>
      )}

      {phase === 'input' && (
        <>
          <Text style={styles.helperText}>
            {lang === 'es'
              ? 'Escribe o dicta con el micrófono del teclado qué le hiciste al vehículo:'
              : 'Type or dictate what maintenance you performed:'}
          </Text>

          <TextInput
            style={styles.multilineInput}
            multiline
            numberOfLines={4}
            placeholder={placeholderText}
            placeholderTextColor={theme.colors.gray400}
            value={rawText}
            onChangeText={setRawText}
            textAlignVertical="top"
            autoFocus
          />

          {errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}

          <View style={styles.buttonRow}>
            <Pressable style={styles.cancelButton} onPress={onClose}>
              <Text style={styles.cancelText}>{t.listening.cancel}</Text>
            </Pressable>
            <Pressable style={styles.saveButton} onPress={handleAnalyze}>
              <Text style={styles.saveText}>
                {lang === 'es' ? 'Procesar' : 'Analyze'}
              </Text>
            </Pressable>
          </View>
        </>
      )}

      {phase === 'recognized' && (
        <>
          <View style={styles.dataList}>
            <EditableDataRow
              icon={
                <Wrench
                  color={theme.colors.primary[500]}
                  size={18}
                  strokeWidth={2}
                />
              }
              label={t.listening.action}
              value={action}
              onChangeText={setAction}
            />
            <View style={styles.divider} />
            <EditableDataRow
              icon={
                <Package
                  color={theme.colors.accent[500]}
                  size={18}
                  strokeWidth={2}
                />
              }
              label={t.listening.part}
              value={part}
              onChangeText={setPart}
            />
            <View style={styles.divider} />
            <EditableDataRow
              icon={
                <Gauge color={theme.colors.success} size={18} strokeWidth={2} />
              }
              label={`${t.listening.mileage} (${distanceUnit})`}
              value={mileage}
              onChangeText={setMileage}
              keyboardType="numeric"
            />
          </View>

          {errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}

          <View style={styles.buttonRow}>
            <Pressable
              style={styles.cancelButton}
              onPress={() => setPhase('input')}
              disabled={saving}
            >
              <Text style={styles.cancelText}>
                {lang === 'es' ? 'Volver' : 'Back'}
              </Text>
            </Pressable>
            <Pressable
              style={[styles.saveButton, saving && styles.buttonDisabled]}
              onPress={handleConfirmSave}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color={theme.colors.white} size="small" />
              ) : (
                <>
                  <Check color={theme.colors.white} size={18} strokeWidth={2.5} />
                  <Text style={styles.saveText}>{t.listening.save}</Text>
                </>
              )}
            </Pressable>
          </View>
        </>
      )}
    </AppModal>
  );
}

function EditableDataRow({
  icon,
  label,
  value,
  onChangeText,
  keyboardType = 'default',
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  keyboardType?: 'default' | 'numeric';
}) {
  return (
    <View style={styles.dataRow}>
      <View style={styles.dataIcon}>{icon}</View>
      <View style={styles.dataContent}>
        <Text style={styles.dataLabel}>{label}</Text>
        <TextInput
          style={styles.dataInput}
          value={value}
          onChangeText={onChangeText}
          keyboardType={keyboardType}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  listeningContainer: {
    alignItems: 'center',
    gap: theme.spacing.xxl,
  },
  listeningText: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.xxl,
    color: theme.colors.white,
    letterSpacing: 0.5,
  },
  helperText: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray500,
    marginBottom: theme.spacing.sm,
  },
  multilineInput: {
    minHeight: 100,
    borderWidth: 1.5,
    borderColor: theme.colors.gray200,
    borderRadius: theme.radius.md,
    padding: theme.spacing.md,
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.gray900,
    backgroundColor: theme.colors.background,
    marginBottom: theme.spacing.md,
  },
  errorText: {
    fontFamily: theme.typography.fontFamily.medium,
    fontSize: theme.typography.fontSize.xs,
    color: '#DC2626',
    marginBottom: theme.spacing.md,
  },
  dataList: {
    gap: 0,
    marginBottom: theme.spacing.lg,
  },
  dataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: theme.spacing.sm + 2,
    gap: theme.spacing.md,
  },
  dataIcon: {
    width: 38,
    height: 38,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.gray100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dataContent: {
    flex: 1,
    gap: 2,
  },
  dataLabel: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.gray500,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  dataInput: {
    fontFamily: theme.typography.fontFamily.medium,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.gray900,
    paddingVertical: 2,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.gray200,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: theme.colors.gray200,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: theme.spacing.md,
  },
  cancelButton: {
    flex: 1,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radius.md,
    borderWidth: 1.5,
    borderColor: theme.colors.gray200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray600,
  },
  saveButton: {
    flex: 1,
    flexDirection: 'row',
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primary[500],
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xs,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  saveText: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.white,
  },
});