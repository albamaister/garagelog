import { Platform } from 'react-native';
import { File } from 'expo-file-system';
import { supabase } from '@/service/supabase';

const API_URL = process.env.EXPO_PUBLIC_API_URL;
const AUDIO_PARSE_TIMEOUT_MS = 30_000;
const DEFAULT_REQUEST_TIMEOUT_MS = 10_000;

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

// Thrown when the Free plan vehicle limit blocks creating another vehicle
export class VehicleLimitError extends Error {
  constructor(message: string = 'Free plan is limited to 1 vehicle.') {
    super(message);
    this.name = 'VehicleLimitError';
  }
}

// Thrown when there is no session or the backend answers HTTP 401
export class UnauthorizedError extends Error {
  constructor(message: string = 'Your session has expired. Please sign in again.') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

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
  createdAt?: string;
}

export interface ApiUserProfile {
  id: string;
  email: string;
  name: string | null;
  subscriptionTier: 'free' | 'premium';
  limits: { maxFreeVehicles: number };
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

export async function getAuthHeaders(): Promise<{ Authorization: string }> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const token = session?.access_token;

  if (!token) {
    throw new UnauthorizedError();
  }

  return { Authorization: `Bearer ${token}` };
}

// JSON requests go through here so auth headers and 401 handling stay uniform
async function authorizedFetch(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const authHeaders = await getAuthHeaders();

  // Fail fast when the server is unreachable, unless the caller manages its own signal
  const controller = init.signal ? null : new AbortController();
  const timeoutId = controller
    ? setTimeout(() => controller.abort(), DEFAULT_REQUEST_TIMEOUT_MS)
    : null;

  try {
    const response = await fetch(`${getBaseUrl()}${path}`, {
      ...init,
      signal: init.signal ?? controller?.signal,
      headers: {
        ...(init.headers as Record<string, string> | undefined),
        ...authHeaders,
      },
    });

    if (response.status === 401) {
      throw new UnauthorizedError();
    }

    return response;
  } catch (error) {
    if (controller?.signal.aborted) {
      throw new Error('Request timed out. Could not reach the server.');
    }
    throw error;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

function jsonRequest(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

async function safeReadJson(response: Response): Promise<any | null> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

async function readJsonOrThrow(
  response: Response,
  fallbackMessage: string
): Promise<any> {
  const json = await safeReadJson(response);
  if (!response.ok || !json?.success) {
    throw new Error(json?.error || fallbackMessage);
  }
  return json;
}

function toSnapshot(json: any): MaintenanceSnapshot {
  return {
    vehicle: json.vehicle,
    records: json.data ?? [],
    intervals: json.intervals ?? [],
    alerts: json.alerts ?? [],
    nextAlert: json.nextAlert ?? null,
  };
}

export async function parseMaintenanceText(
  text: string
): Promise<ParsedMaintenance> {
  const response = await authorizedFetch(
    '/api/parse-maintenance',
    jsonRequest('POST', { text })
  );

  const json = await readJsonOrThrow(response, 'Could not parse maintenance text');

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

export async function parseMaintenanceAudio(
  uri: string
): Promise<ParsedAudioMaintenance> {
  const authHeaders = await getAuthHeaders();
  const { name, type } = inferAudioFile(uri);
  const formData = new FormData();
  let localFile: File | null = null;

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
    localFile = file;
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
      headers: authHeaders,
      body: formData,
      signal: controller.signal,
    });

    if (response.status === 401) {
      throw new UnauthorizedError();
    }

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
    if (error instanceof AudioParseError || error instanceof UnauthorizedError) {
      throw error;
    }
    if (controller.signal.aborted) {
      throw new AudioParseError('The audio analysis timed out', { code: 'TIMEOUT' });
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
    try {
      if (localFile && localFile.exists) {
        localFile.delete();
      }
    } catch {
      // A cleanup failure must not mask the upload result or error
    }
  }
}

export async function getVehicles(): Promise<ApiVehicle[]> {
  const response = await authorizedFetch('/api/vehicles');
  const json = await readJsonOrThrow(response, 'Could not load vehicles');
  return json.data ?? [];
}

export async function createVehicle(payload: {
  make: string;
  model: string;
  year: number;
  currentMileage: number;
  distanceUnit: DistanceUnit;
}): Promise<ApiVehicle> {
  // The backend only accepts strict JSON integers for these fields
  const body = {
    ...payload,
    year: Math.trunc(payload.year),
    currentMileage: Math.trunc(payload.currentMileage),
  };
  const response = await authorizedFetch('/api/vehicles', jsonRequest('POST', body));
  const json = await safeReadJson(response);

  // Checked before the generic error path so the UI can open the paywall
  if (response.status === 403 && json?.code === 'VEHICLE_LIMIT_REACHED') {
    throw new VehicleLimitError(json?.error || 'Free plan is limited to 1 vehicle.');
  }
  if (!response.ok || !json?.success) {
    throw new Error(json?.error || 'Could not create vehicle');
  }
  return json.data;
}

export async function getMe(): Promise<ApiUserProfile> {
  const response = await authorizedFetch('/api/me');
  const json = await readJsonOrThrow(response, 'Could not load the account profile');
  return json.data;
}

// Development/sandbox only: the backend rejects this in production
export async function updateDevTier(
  subscriptionTier: 'free' | 'premium'
): Promise<ApiUserProfile> {
  const response = await authorizedFetch(
    '/api/me/tier',
    jsonRequest('PATCH', { subscriptionTier })
  );
  const json = await readJsonOrThrow(response, 'Could not update the subscription tier');
  return json.data;
}

export async function updateVehicle(
  vehicleId: string,
  payload: { make?: string; model?: string; year?: number }
): Promise<ApiVehicle> {
  const response = await authorizedFetch(
    `/api/vehicles/${encodeURIComponent(vehicleId)}`,
    jsonRequest('PATCH', {
      ...payload,
      ...(payload.year !== undefined ? { year: Math.trunc(payload.year) } : {}),
    })
  );
  const json = await readJsonOrThrow(response, 'Could not update vehicle');
  return json.data;
}

export async function deleteVehicle(vehicleId: string): Promise<void> {
  const response = await authorizedFetch(
    `/api/vehicles/${encodeURIComponent(vehicleId)}`,
    { method: 'DELETE' }
  );
  await readJsonOrThrow(response, 'Could not delete vehicle');
}

export async function getMaintenanceHistory(
  vehicleId: string
): Promise<MaintenanceSnapshot> {
  const response = await authorizedFetch(
    `/api/vehicles/${encodeURIComponent(vehicleId)}/maintenance`
  );
  const json = await readJsonOrThrow(response, 'Could not load maintenance history');
  return toSnapshot(json);
}

export async function saveMaintenanceRecord(
  vehicleId: string,
  payload: {
    action: string;
    part: string;
    mileage: number | null;
  }
): Promise<ApiMaintenanceRecord> {
  const response = await authorizedFetch(
    `/api/vehicles/${encodeURIComponent(vehicleId)}/maintenance`,
    jsonRequest('POST', payload)
  );
  const json = await readJsonOrThrow(response, 'Could not save maintenance record');
  return json.data;
}

export async function updateServiceInterval(
  vehicleId: string,
  payload: {
    part: string;
    mileageInterval: number;
    monthsInterval: number;
  }
): Promise<ApiServiceInterval> {
  const response = await authorizedFetch(
    `/api/vehicles/${encodeURIComponent(vehicleId)}/intervals`,
    jsonRequest('PUT', payload)
  );
  const json = await readJsonOrThrow(response, 'Could not update service interval');
  return json.data;
}

export async function updateVehicleMileage(
  vehicleId: string,
  currentMileage: number
): Promise<{
  vehicle: ApiVehicle;
  alerts: ApiServiceAlert[];
  nextAlert: ApiServiceAlert | null;
}> {
  const response = await authorizedFetch(
    `/api/vehicles/${encodeURIComponent(vehicleId)}/mileage`,
    jsonRequest('PATCH', { currentMileage: Math.trunc(currentMileage) })
  );
  const json = await readJsonOrThrow(response, 'Could not update vehicle mileage');

  return {
    vehicle: json.vehicle,
    alerts: json.alerts ?? [],
    nextAlert: json.nextAlert ?? null,
  };
}

export async function updateVehicleUnit(
  vehicleId: string,
  distanceUnit: DistanceUnit,
  convertExisting: boolean = true
): Promise<MaintenanceSnapshot> {
  const response = await authorizedFetch(
    `/api/vehicles/${encodeURIComponent(vehicleId)}/unit`,
    jsonRequest('PATCH', { distanceUnit, convertExisting })
  );
  const json = await readJsonOrThrow(response, 'Could not update distance unit');
  return toSnapshot(json);
}
