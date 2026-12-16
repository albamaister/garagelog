import { Platform } from 'react-native';
import { File } from 'expo-file-system';

const API_URL = process.env.EXPO_PUBLIC_API_URL;
const AUDIO_PARSE_TIMEOUT_MS = 30_000;

export type DistanceUnit = 'mi' | 'km';

export interface ParsedMaintenance {
  action: string;
  part: string;
  mileage: number | null;
}

export interface ParsedAudioMaintenance extends ParsedMaintenance {
  transcript: string;
}

export type AudioParseErrorCode =
  | 'NO_MAINTENANCE_DETECTED'
  | 'FILE_TOO_LARGE'
  | 'TIMEOUT';

export class AudioParseError extends Error {
  code?: AudioParseErrorCode;
  transcript?: string;

  constructor(
    message: string,
    options: { code?: AudioParseErrorCode; transcript?: string } = {}
  ) {
    super(message);
    this.name = 'AudioParseError';
    this.code = options.code;
    this.transcript = options.transcript;
  }
}

export interface ApiVehicle {
  id: string;
  userId: string;
  make: string;
  model: string;
  year: number;
  currentMileage: number;
  distanceUnit: DistanceUnit;
}

export interface ApiMaintenanceRecord {
  id: string;
  vehicleId: string;
  action: string;
  part: string;
  mileage: number;
  date: string;
  isAiGenerated: boolean;
}

export interface ApiServiceInterval {
  id: string;
  vehicleId: string;
  part: string;
  mileageInterval: number;
  monthsInterval: number;
}

export type AlertStatus = 'overdue' | 'due_soon' | 'ok' | 'untracked';
export type AlertTrigger = 'mileage' | 'time' | 'none';

export interface ApiServiceAlert {
  intervalId: string;
  part: string;
  mileageInterval: number;
  monthsInterval: number;
  status: AlertStatus;
  trigger: AlertTrigger;
  progress: number;
  lastServiceDate: string | null;
  lastServiceMileage: number | null;
  nextDueMileage: number | null;
  milesRemaining: number | null;
  nextDueDate: string | null;
  daysRemaining: number | null;
}

export interface MaintenanceSnapshot {
  vehicle: ApiVehicle;
  records: ApiMaintenanceRecord[];
  intervals: ApiServiceInterval[];
  alerts: ApiServiceAlert[];
  nextAlert: ApiServiceAlert | null;
}

function getBaseUrl(): string {
  if (!API_URL) {
    throw new Error('Missing EXPO_PUBLIC_API_URL in frontend/.env');
  }
  return API_URL.replace(/\/$/, '');
}

export async function parseMaintenanceText(
  text: string
): Promise<ParsedMaintenance> {
  const response = await fetch(`${getBaseUrl()}/api/parse-maintenance`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });

  const json = await response.json();
  if (!response.ok || !json.success) {
    throw new Error(json.error || 'Could not parse maintenance text');
  }

  return {
    action: json.data?.action ?? '',
    part: json.data?.part ?? '',
    mileage: typeof json.data?.mileage === 'number' ? json.data.mileage : null,
  };
}

const AUDIO_MIME_BY_EXTENSION: Record<string, string> = {
  m4a: 'audio/mp4',
  mp4: 'audio/mp4',
  aac: 'audio/aac',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  webm: 'audio/webm',
  ogg: 'audio/ogg',
  '3gp': 'audio/3gpp',
};

function inferAudioFile(uri: string): { name: string; type: string } {
  const extension = uri.split(/[?#]/)[0].match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase();
  const type = extension ? AUDIO_MIME_BY_EXTENSION[extension] : undefined;
  if (!extension || !type) {
    return { name: 'recording.m4a', type: 'audio/mp4' };
  }
  return { name: `recording.${extension}`, type };
}

async function safeReadJson(response: Response): Promise<any | null> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export async function parseMaintenanceAudio(
  uri: string
): Promise<ParsedAudioMaintenance> {
  const { name, type } = inferAudioFile(uri);
  const formData = new FormData();

  if (Platform.OS === 'web') {
    // Browsers expose recordings as blob URLs instead of native file descriptors
    const blob = await (await fetch(uri)).blob();
    formData.append('audio', blob, name);
  } else {
    // Expo's fetch only accepts string, Blob, or objects exposing bytes() as multipart
    // parts (the legacy { uri, name, type } descriptor throws "Unsupported FormDataPart
    // implementation"). File.bytes() reads the recording; the wrapper pins the filename
    // and MIME type, since File.type is inferred from the extension and may be null.
    const file = new File(uri);
    formData.append(
      'audio',
      { name, type, bytes: () => file.bytes() } as unknown as Blob,
      name
    );
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), AUDIO_PARSE_TIMEOUT_MS);

  try {
    // No manual Content-Type: React Native must add the multipart boundary itself
    const response = await fetch(`${getBaseUrl()}/api/parse-maintenance/audio`, {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });

    const json = await safeReadJson(response);

    if (response.status === 422) {
      throw new AudioParseError(
        json?.error || 'Could not detect a maintenance entry in the audio',
        {
          code: 'NO_MAINTENANCE_DETECTED',
          transcript: typeof json?.transcript === 'string' ? json.transcript : '',
        }
      );
    }

    if (response.status === 413) {
      throw new AudioParseError(json?.error || 'Audio file is too large', {
        code: 'FILE_TOO_LARGE',
      });
    }

    if (!response.ok || !json?.success || !json.data) {
      throw new AudioParseError(
        json?.error || `Could not parse maintenance audio (HTTP ${response.status})`
      );
    }

    return {
      action: json.data.action ?? '',
      part: json.data.part ?? '',
      mileage: typeof json.data.mileage === 'number' ? json.data.mileage : null,
      transcript: typeof json.data.transcript === 'string' ? json.data.transcript : '',
    };
  } catch (error) {
    if (error instanceof AudioParseError) throw error;
    if (controller.signal.aborted) {
      throw new AudioParseError('The audio analysis timed out', { code: 'TIMEOUT' });
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function getMaintenanceHistory(): Promise<MaintenanceSnapshot> {
  const response = await fetch(`${getBaseUrl()}/api/maintenance`);
  const json = await response.json();

  if (!response.ok || !json.success) {
    throw new Error(json.error || 'Could not load maintenance history');
  }

  return {
    vehicle: json.vehicle,
    records: json.data,
    intervals: json.intervals ?? [],
    alerts: json.alerts ?? [],
    nextAlert: json.nextAlert ?? null,
  };
}

export async function saveMaintenanceRecord(payload: {
  action: string;
  part: string;
  mileage: number | null;
}): Promise<ApiMaintenanceRecord> {
  const response = await fetch(`${getBaseUrl()}/api/maintenance`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const json = await response.json();
  if (!response.ok || !json.success) {
    throw new Error(json.error || 'Could not save maintenance record');
  }

  return json.data;
}

export async function updateServiceInterval(payload: {
  part: string;
  mileageInterval: number;
  monthsInterval: number;
}): Promise<ApiServiceInterval> {
  const response = await fetch(`${getBaseUrl()}/api/intervals`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const json = await response.json();
  if (!response.ok || !json.success) {
    throw new Error(json.error || 'Could not update service interval');
  }

  return json.data;
}

export async function updateVehicleMileage(currentMileage: number): Promise<{
  vehicle: ApiVehicle;
  alerts: ApiServiceAlert[];
  nextAlert: ApiServiceAlert | null;
}> {
  const response = await fetch(`${getBaseUrl()}/api/vehicle/mileage`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentMileage }),
  });

  const json = await response.json();
  if (!response.ok || !json.success) {
    throw new Error(json.error || 'Could not update vehicle mileage');
  }

  return {
    vehicle: json.vehicle,
    alerts: json.alerts ?? [],
    nextAlert: json.nextAlert ?? null,
  };
}

export async function updateVehicleUnit(
  distanceUnit: DistanceUnit,
  convertExisting: boolean = true
): Promise<MaintenanceSnapshot> {
  const response = await fetch(`${getBaseUrl()}/api/vehicle/unit`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ distanceUnit, convertExisting }),
  });

  const json = await response.json();
  if (!response.ok || !json.success) {
    throw new Error(json.error || 'Could not update distance unit');
  }

  return {
    vehicle: json.vehicle,
    records: json.data ?? [],
    intervals: json.intervals ?? [],
    alerts: json.alerts ?? [],
    nextAlert: json.nextAlert ?? null,
  };
}