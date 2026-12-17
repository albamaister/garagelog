import { Vehicle, MaintenanceRecord } from '@/types';

export const mockVehicles: Vehicle[] = [
  { id: 'v1', make: 'Toyota', modelName: 'Corolla', year: 2021, name: 'Mi Corolla', model: 'Toyota Corolla 2021', plate: 'ABC-123', mileage: 45200, emoji: '🚗' },
  { id: 'v2', make: 'Ford', modelName: 'Ranger', year: 2019, name: 'La Camioneta', model: 'Ford Ranger 2019', plate: 'XYZ-789', mileage: 78500, emoji: '🛻' },
  { id: 'v3', make: 'Yamaha', modelName: 'MT-07', year: 2023, name: 'Moto', model: 'Yamaha MT-07 2023', plate: 'MOT-001', mileage: 8200, emoji: '🏍️' },
];

export const mockHistory: MaintenanceRecord[] = [
  {
    id: 'r1',
    date: '2026-10-01',
    action: 'Cambio de aceite',
    part: 'Aceite sintético 5W-30',
    mileage: 45000,
    notes: 'Filtro de aceite también cambiado',
    vehicleId: 'v1',
  },
  {
    id: 'r2',
    date: '2026-09-15',
    action: 'Revisión de frenos',
    part: 'Pastillas de freno delanteras',
    mileage: 44500,
    vehicleId: 'v1',
  },
  {
    id: 'r3',
    date: '2026-08-20',
    action: 'Rotación de llantas',
    part: '4 llantas Michelin',
    mileage: 43800,
    vehicleId: 'v1',
  },
  {
    id: 'r4',
    date: '2026-07-10',
    action: 'Cambio de filtros',
    part: 'Filtro de aire + filtro de cabina',
    mileage: 43000,
    vehicleId: 'v1',
  },
  {
    id: 'r5',
    date: '2026-06-01',
    action: 'Revisión general',
    part: 'Diagnóstico computarizado',
    mileage: 42100,
    notes: 'Todo en orden, sin alertas',
    vehicleId: 'v1',
  },
  {
    id: 'r6',
    date: '2026-05-05',
    action: 'Cambio de batería',
    part: 'Batería 12V 60Ah',
    mileage: 41500,
    vehicleId: 'v1',
  },
];

export const mockExtractedData = {
  action: 'Cambio de aceite',
  part: 'Aceite sintético 5W-30',
  mileage: 45200,
};
