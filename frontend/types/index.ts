export type Language = 'es' | 'en';

export interface Vehicle {
  id: string;
  make: string;
  modelName: string;
  year: number;
  name: string;
  model: string;
  plate: string;
  mileage: number;
  emoji: string;
  distanceUnit?: 'mi' | 'km';
}

export interface MaintenanceRecord {
  id: string;
  date: string;
  action: string;
  part: string;
  mileage: number;
  notes?: string;
  vehicleId: string;
}

export interface ExtractedData {
  action: string;
  part: string;
  mileage: number;
}

export type SubscriptionTier = 'free' | 'premium';
