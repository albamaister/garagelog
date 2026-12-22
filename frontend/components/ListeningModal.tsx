import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Pressable,
  TextInput,
  ActivityIndicator,
  Linking,
} from 'react-native';
import {
  Check,
  Wrench,
  Package,
  Gauge,
  Mic,
  Square,
  Keyboard,
} from 'lucide-react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import { theme } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import {
  AudioParseError,
  ParsedMaintenance,
  UnauthorizedError,
  parseMaintenanceAudio,
  parseMaintenanceText,
  saveMaintenanceRecord,
} from '@/service/api';
import { formatAction, formatPart } from '@/utils/formatMaintenance';
import { AppModal } from './AppModal';
import { VoiceWave } from './VoiceWave';

interface ListeningModalProps {
  visible: boolean;
  onClose: () => void;
  onSave: () => void;
}

type Phase = 'recording' | 'input' | 'processing' | 'recognized';
type Source = 'text' | 'audio';

// Recordings shorter than this are treated as accidental taps
const MIN_RECORDING_MS = 800;
// Abandoned recordings are stopped and submitted automatically at this length
const MAX_RECORDING_MS = 30_000;

function formatElapsed(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function ListeningModal({
  visible,
  onClose,
  onSave,
}: ListeningModalProps) {
  const {
    t,
    lang,
    selectedVehicle,
    selectedVehicleId,
    distanceUnit,
    refreshMaintenance,
    markOdometerActivity,
    logout,
  } = useApp();

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const [phase, setPhase] = useState<Phase>('recording');
  const [source, setSource] = useState<Source>('text');
  const [rawText, setRawText] = useState('');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [micDenied, setMicDenied] = useState(false);

  // What the AI heard (audio flow), shown on the review and failure screens
  const [transcript, setTranscript] = useState('');

  // Display values localized to the active UI language
  const [action, setAction] = useState('');
  const [part, setPart] = useState('');
  const [mileage, setMileage] = useState('');

  // Original canonical keys returned by Gemini
  const [canonicalAction, setCanonicalAction] = useState('');
  const [canonicalPart, setCanonicalPart] = useState('');

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Incremented on every start/teardown so stale async work can detect cancellation
  const sessionRef = useRef(0);
  const recordingActiveRef = useRef(false);
  const startedAtRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoStopRef = useRef<() => void>(() => {});

  const clearTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  // Stops the recorder if it is active and releases the microphone audio mode
  const stopRecorder = async () => {
    clearTimer();
    recordingActiveRef.current = false;
    startedAtRef.current = null;

    try {
      const status = recorder.getStatus();
      if (status.isRecording || status.canRecord) {
        await recorder.stop();
      }
    } catch {
      // The recorder may be unprepared or already released
    }

    try {
      await setAudioModeAsync({ allowsRecording: false });
    } catch {
      // Best effort: nothing else to restore
    }
  };

  const resetEntryState = () => {
    setSource('text');
    setRawText('');
    setElapsedSeconds(0);
    setMicDenied(false);
    setTranscript('');
    setAction('');
    setPart('');
    setMileage('');
    setCanonicalAction('');
    setCanonicalPart('');
    setSaving(false);
    setErrorMsg(null);
  };

  const startRecording = async () => {
    const session = ++sessionRef.current;
    const isCancelled = () => session !== sessionRef.current;

    setErrorMsg(null);
    setTranscript('');
    setElapsedSeconds(0);
    setPhase('recording');

    await stopRecorder();
    if (isCancelled()) return;

    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (isCancelled()) return;

      if (!permission.granted) {
        setMicDenied(true);
        setPhase('input');
        return;
      }
      setMicDenied(false);

      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      if (isCancelled()) {
        await stopRecorder();
        return;
      }

      await recorder.prepareToRecordAsync();
      if (isCancelled()) {
        await stopRecorder();
        return;
      }

      recorder.record();
      recordingActiveRef.current = true;
      startedAtRef.current = Date.now();

      timerRef.current = setInterval(() => {
        if (startedAtRef.current === null) return;
        const elapsedMs = Date.now() - startedAtRef.current;
        setElapsedSeconds(Math.floor(elapsedMs / 1000));
        if (elapsedMs >= MAX_RECORDING_MS) {
          autoStopRef.current();
        }
      }, 250);
    } catch {
      await stopRecorder();
      if (isCancelled()) return;
      setErrorMsg(
        lang === 'es'
          ? 'No se pudo iniciar la grabación. Puedes escribir el mantenimiento.'
          : 'Could not start recording. You can type the maintenance instead.'
      );
      setPhase('input');
    }
  };

  const applyParsed = (parsed: ParsedMaintenance, from: Source) => {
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
    setSource(from);
    setPhase('recognized');
  };

  const getAudioErrorMessage = (error: unknown): string => {
    if (error instanceof AudioParseError) {
      if (error.code === 'NO_MAINTENANCE_DETECTED') {
        return lang === 'es'
          ? 'No detectamos un mantenimiento en tu audio. Graba de nuevo o escríbelo.'
          : "We couldn't detect a maintenance entry in your audio. Record again or type it.";
      }
      if (error.code === 'FILE_TOO_LARGE') {
        return lang === 'es'
          ? 'La grabación es demasiado grande. Intenta una nota más corta.'
          : 'The recording is too large. Try a shorter note.';
      }
      if (error.code === 'TIMEOUT') {
        return lang === 'es'
          ? 'El análisis tardó demasiado. Revisa tu conexión e intenta de nuevo.'
          : 'The analysis took too long. Check your connection and try again.';
      }
    }
    return lang === 'es'
      ? 'No se pudo analizar el audio. Graba de nuevo o escríbelo.'
      : 'Could not analyze the audio. Record again or type it.';
  };

  const handleStopAndAnalyze = async () => {
    if (!recordingActiveRef.current || startedAtRef.current === null) return;

    const session = sessionRef.current;
    const isCancelled = () => session !== sessionRef.current;
    const durationMs = Date.now() - startedAtRef.current;

    await stopRecorder();
    if (isCancelled()) return;

    if (durationMs < MIN_RECORDING_MS) {
      setErrorMsg(
        lang === 'es'
          ? 'La grabación fue muy corta. Graba de nuevo o escribe el mantenimiento.'
          : 'The recording was too short. Record again or type the maintenance.'
      );
      setPhase('input');
      return;
    }

    const uri = recorder.uri;
    if (!uri) {
      setErrorMsg(
        lang === 'es'
          ? 'No se pudo guardar la grabación. Intenta de nuevo.'
          : 'The recording could not be saved. Please try again.'
      );
      setPhase('input');
      return;
    }

    setErrorMsg(null);
    setPhase('processing');

    try {
      const parsed = await parseMaintenanceAudio(uri);
      if (isCancelled()) return;
      setTranscript(parsed.transcript);
      applyParsed(parsed, 'audio');
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        handleSessionExpired(isCancelled());
        return;
      }

      const isHandledAudioError =
        error instanceof AudioParseError && Boolean(error.code);

      if (__DEV__ && !isHandledAudioError) {
        console.error('Audio parse failed:', { uri, error });
      }
      if (isCancelled()) return;
      if (error instanceof AudioParseError && error.transcript) {
        setTranscript(error.transcript);
      }
      setErrorMsg(getAudioErrorMessage(error));
      setPhase('input');
    }
  };
  autoStopRef.current = handleStopAndAnalyze;

  // Invalidates pending async work and frees the microphone
  const teardown = () => {
    sessionRef.current += 1;
    void stopRecorder();
  };

  useEffect(() => {
    if (!visible) return;
    if (visible) {
      resetEntryState();
      void startRecording();
    }
    // Also runs on modal close, Android back (via onClose) and unmount
    return teardown;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const handleClose = () => {
    teardown();
    onClose();
  };

  // The session is gone: close this modal and sign out; the auth guard shows the login screen
  const handleSessionExpired = (alreadyClosed: boolean) => {
    if (!alreadyClosed) handleClose();
    void logout();
  };

  const handleSwitchToText = () => {
    teardown();
    setErrorMsg(null);
    setPhase('input');
  };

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
    setTranscript('');
    setPhase('processing');

    try {
      const parsed = await parseMaintenanceText(trimmed);
      applyParsed(parsed, 'text');
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        handleSessionExpired(false);
        return;
      }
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
    if (!selectedVehicleId) {
      setErrorMsg(
        lang === 'es'
          ? 'Selecciona un vehículo antes de guardar.'
          : 'Select a vehicle before saving.'
      );
      return;
    }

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

      await saveMaintenanceRecord(selectedVehicleId, {
        action: actionToSave,
        part: partToSave,
        mileage: parsedMileage,
      });

      // A logged service restarts the odometer reminder clock
      void markOdometerActivity();
      await refreshMaintenance();
      onSave();
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        handleSessionExpired(false);
        return;
      }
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

  const voiceHint =
    lang === 'es'
      ? distanceUnit === 'km'
        ? 'Ej: Cambié el aceite a los 52,000 km'
        : 'Ej: Cambié el aceite a las 52,000 millas'
      : distanceUnit === 'km'
        ? 'e.g. Changed engine oil at 52,000 km'
        : 'e.g. Changed engine oil at 52,000 miles';

  const showHeardQuote = phase === 'input' && transcript.trim().length > 0;

  return (
    <AppModal
      visible={visible}
      onClose={handleClose}
      variant={phase === 'processing' || phase === 'recording' ? 'bare' : 'center'}
      title={modalTitle}
      disableClose={saving || phase === 'processing'}
    >
      {phase === 'recording' && (
        <Animated.View
          style={styles.listeningContainer}
          entering={FadeIn.duration(250)}
        >
          <Text style={styles.listeningText}>
            {lang === 'es'
              ? 'Cuéntame qué le hiciste al vehículo'
              : 'Tell me what you did to the vehicle'}
          </Text>
          <VoiceWave />
          <Text style={styles.timerText}>{formatElapsed(elapsedSeconds)}</Text>
          <Text style={styles.recordingHint}>{voiceHint}</Text>

          <Pressable style={styles.stopButton} onPress={handleStopAndAnalyze}>
            <Square color={theme.colors.white} size={18} fill={theme.colors.white} />
            <Text style={styles.saveText}>
              {lang === 'es' ? 'Detener y analizar' : 'Stop & analyze'}
            </Text>
          </Pressable>

          <Pressable onPress={handleClose} hitSlop={8}>
            <Text style={styles.recordingCancelText}>{t.listening.cancel}</Text>
          </Pressable>

          <Pressable
            style={styles.typeInsteadLink}
            onPress={handleSwitchToText}
            hitSlop={8}
          >
            <Keyboard color={theme.colors.gray300} size={14} strokeWidth={2} />
            <Text style={styles.typeInsteadText}>
              {lang === 'es' ? 'Escribir en su lugar' : 'Type instead'}
            </Text>
          </Pressable>
        </Animated.View>
      )}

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
          {micDenied && (
            <View style={styles.noticeBox}>
              <Text style={styles.noticeText}>
                {lang === 'es'
                  ? 'El acceso al micrófono está desactivado. Actívalo en los ajustes del dispositivo para grabar con tu voz, o escribe el mantenimiento.'
                  : 'Microphone access is disabled. Enable it in your device settings to record by voice, or type the maintenance.'}
              </Text>
              <Pressable onPress={() => Linking.openSettings()} hitSlop={8}>
                <Text style={styles.noticeLink}>
                  {lang === 'es' ? 'Abrir ajustes' : 'Open settings'}
                </Text>
              </Pressable>
            </View>
          )}

          {showHeardQuote && (
            <View style={styles.quoteBox}>
              <Text style={styles.quoteLabel}>
                {lang === 'es' ? 'Esto escuchamos:' : 'This is what we heard:'}
              </Text>
              <Text style={styles.quoteText}>{`«${transcript.trim()}»`}</Text>
            </View>
          )}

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
          />

          {errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}

          <Pressable
            style={styles.recordVoiceButton}
            onPress={() => void startRecording()}
          >
            <Mic color={theme.colors.primary[500]} size={16} strokeWidth={2} />
            <Text style={styles.recordVoiceText}>
              {lang === 'es' ? 'Grabar voz' : 'Record voice'}
            </Text>
          </Pressable>

          <View style={styles.buttonRow}>
            <Pressable style={styles.cancelButton} onPress={handleClose}>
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
          {source === 'audio' && transcript.trim().length > 0 && (
            <View style={styles.quoteBox}>
              <Text style={styles.quoteText}>{`«${transcript.trim()}»`}</Text>
            </View>
          )}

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
              onPress={() =>
                source === 'audio' ? void startRecording() : setPhase('input')
              }
              disabled={saving}
            >
              <Text style={styles.cancelText}>
                {source === 'audio'
                  ? lang === 'es'
                    ? 'Grabar de nuevo'
                    : 'Record again'
                  : lang === 'es'
                    ? 'Volver'
                    : 'Back'}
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

          <Pressable
            style={styles.cancelLink}
            onPress={handleClose}
            disabled={saving}
            hitSlop={8}
          >
            <Text style={styles.cancelLinkText}>{t.listening.cancel}</Text>
          </Pressable>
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
    textAlign: 'center',
    paddingHorizontal: theme.spacing.lg,
  },
  timerText: {
    fontFamily: theme.typography.fontFamily.bold,
    fontSize: theme.typography.fontSize.display,
    color: theme.colors.white,
    marginVertical: -theme.spacing.md,
  },
  recordingHint: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray300,
    textAlign: 'center',
    paddingHorizontal: theme.spacing.xl,
    marginTop: -theme.spacing.md,
  },
  stopButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.xl,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.primary[500],
  },
  recordingCancelText: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.white,
  },
  typeInsteadLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    marginTop: -theme.spacing.md,
  },
  typeInsteadText: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray300,
    textDecorationLine: 'underline',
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
    color: theme.colors.error,
    marginBottom: theme.spacing.md,
  },
  noticeBox: {
    backgroundColor: theme.colors.accent[50],
    borderRadius: theme.radius.md,
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.md,
  },
  noticeText: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.gray700,
  },
  noticeLink: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.accent[600],
  },
  quoteBox: {
    backgroundColor: theme.colors.gray50,
    borderLeftWidth: 3,
    borderLeftColor: theme.colors.gray300,
    borderRadius: theme.radius.sm,
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.md,
    gap: 2,
  },
  quoteLabel: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.gray500,
  },
  quoteText: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.sm,
    fontStyle: 'italic',
    color: theme.colors.gray600,
  },
  recordVoiceButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xs,
    paddingVertical: theme.spacing.sm,
    marginBottom: theme.spacing.md,
  },
  recordVoiceText: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.primary[500],
  },
  cancelLink: {
    alignSelf: 'center',
    marginTop: theme.spacing.md,
  },
  cancelLinkText: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray500,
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
