import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  ReactNode,
} from 'react';
import { Language, SubscriptionTier, Vehicle, MaintenanceRecord } from '@/types';
import { translations, TranslationDict } from '@/constants/translations';
import { mockVehicles } from '@/constants/vehicles';
import {
  getMaintenanceHistory,
  updateServiceInterval,
  updateVehicleMileage,
  updateVehicleUnit,
  ApiServiceAlert,
  ApiServiceInterval,
  DistanceUnit,
  MaintenanceSnapshot,
} from '@/service/api';

interface AppState {
  // i18n
  lang: Language;
  setLang: (lang: Language) => void;
  t: TranslationDict;
  toggleLang: () => void;

  // Auth
  isLoggedIn: boolean;
  login: () => void;
  logout: () => void;

  // Subscription
  tier: SubscriptionTier;
  upgrade: () => void;

  // Vehicles and unit preference
  vehicles: Vehicle[];
  selectedVehicleId: string;
  selectVehicle: (id: string) => void;
  selectedVehicle: Vehicle | undefined;
  distanceUnit: DistanceUnit;
  changeDistanceUnit: (unit: DistanceUnit) => Promise<void>;

  // Maintenance records and interval alerts
  records: MaintenanceRecord[];
  intervals: ApiServiceInterval[];
  alerts: ApiServiceAlert[];
  nextAlert: ApiServiceAlert | null;
  loadingRecords: boolean;
  refreshMaintenance: () => Promise<void>;
  updateMileage: (mileage: number) => Promise<void>;
  saveInterval: (
    part: string,
    mileageInterval: number,
    monthsInterval: number
  ) => Promise<void>;
}

const AppContext = createContext<AppState | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Language>('es');
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [tier, setTier] = useState<SubscriptionTier>('free');
  const [vehicles, setVehicles] = useState<Vehicle[]>(mockVehicles);
  const [selectedVehicleId, setSelectedVehicleId] = useState(mockVehicles[0].id);
  const [distanceUnit, setDistanceUnit] = useState<DistanceUnit>('mi');
  const [records, setRecords] = useState<MaintenanceRecord[]>([]);
  const [intervals, setIntervals] = useState<ApiServiceInterval[]>([]);
  const [alerts, setAlerts] = useState<ApiServiceAlert[]>([]);
  const [nextAlert, setNextAlert] = useState<ApiServiceAlert | null>(null);
  const [loadingRecords, setLoadingRecords] = useState(false);

  const toggleLang = useCallback(() => {
    setLang(prev => (prev === 'es' ? 'en' : 'es'));
  }, []);

  const login = useCallback(() => setIsLoggedIn(true), []);
  const logout = useCallback(() => setIsLoggedIn(false), []);
  const upgrade = useCallback(() => setTier('premium'), []);

  const applySnapshot = useCallback((snapshot: MaintenanceSnapshot) => {
    const {
      vehicle,
      records: apiRecords,
      intervals: apiIntervals,
      alerts: apiAlerts,
      nextAlert: apiNextAlert,
    } = snapshot;

    const mappedVehicle: Vehicle = {
      id: vehicle.id,
      name: `${vehicle.make} ${vehicle.model}`,
      model: `${vehicle.make} ${vehicle.model} ${vehicle.year}`,
      plate: '',
      mileage: vehicle.currentMileage,
      emoji: '🚗',
    };

    const mappedRecords: MaintenanceRecord[] = apiRecords.map(r => ({
      id: r.id,
      vehicleId: r.vehicleId,
      action: r.action,
      part: r.part,
      mileage: r.mileage,
      date: r.date,
    }));

    setVehicles([mappedVehicle]);
    setSelectedVehicleId(mappedVehicle.id);
    setDistanceUnit(vehicle.distanceUnit === 'km' ? 'km' : 'mi');
    setRecords(mappedRecords);
    setIntervals(apiIntervals);
    setAlerts(apiAlerts);
    setNextAlert(apiNextAlert);
  }, []);

  const refreshMaintenance = useCallback(async () => {
    setLoadingRecords(true);
    try {
      const snapshot = await getMaintenanceHistory();
      applySnapshot(snapshot);
    } catch (error) {
      console.error('Failed to sync with backend:', error);
    } finally {
      setLoadingRecords(false);
    }
  }, [applySnapshot]);

  const updateMileage = useCallback(async (mileage: number) => {
    const { vehicle, alerts: updatedAlerts, nextAlert: updatedNext } =
      await updateVehicleMileage(mileage);

    setVehicles(prev =>
      prev.map(v =>
        v.id === vehicle.id ? { ...v, mileage: vehicle.currentMileage } : v
      )
    );
    setAlerts(updatedAlerts);
    setNextAlert(updatedNext);
  }, []);

  const changeDistanceUnit = useCallback(
    async (unit: DistanceUnit) => {
      if (unit === distanceUnit) return;
      const snapshot = await updateVehicleUnit(unit, true);
      applySnapshot(snapshot);
    },
    [distanceUnit, applySnapshot]
  );

  const saveInterval = useCallback(
    async (part: string, mileageInterval: number, monthsInterval: number) => {
      await updateServiceInterval({ part, mileageInterval, monthsInterval });
      await refreshMaintenance();
    },
    [refreshMaintenance]
  );

  useEffect(() => {
    refreshMaintenance();
  }, [refreshMaintenance]);

  const selectedVehicle =
    vehicles.find(v => v.id === selectedVehicleId) ?? vehicles[0];

  const value: AppState = {
    lang,
    setLang,
    t: translations[lang],
    toggleLang,
    isLoggedIn,
    login,
    logout,
    tier,
    upgrade,
    vehicles,
    selectedVehicleId,
    selectVehicle: setSelectedVehicleId,
    selectedVehicle,
    distanceUnit,
    changeDistanceUnit,
    records,
    intervals,
    alerts,
    nextAlert,
    loadingRecords,
    refreshMaintenance,
    updateMileage,
    saveInterval,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}