const API_URL = process.env.EXPO_PUBLIC_API_URL;

export type DistanceUnit = 'mi' | 'km';

export interface ParsedMaintenance {
  action: string;
  part: string;
  mileage: number | null;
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

  return json.data;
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