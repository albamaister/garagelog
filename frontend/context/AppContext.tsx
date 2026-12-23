import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useRef,
  ReactNode,
} from 'react';
import { AppState as NativeAppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as WebBrowser from 'expo-web-browser';
import type { Session } from '@supabase/supabase-js';
import { Language, SubscriptionTier, Vehicle, MaintenanceRecord } from '@/types';
import { translations, TranslationDict } from '@/constants/translations';
import { supabase } from '@/service/supabase';
import {
  DEFAULT_NOTIFICATION_PREFS,
  NotificationPermissionState,
  NotificationPrefs,
  clearAllUserNotifications,
  dismissNotificationPrompt,
  getNotificationPermissionState,
  isNotificationPromptDismissed,
  loadNotificationPrefs,
  reconcileNotifications,
  removeVehicleSnapshot,
  requestNotificationPermission,
  saveNotificationPrefs,
  saveVehicleSnapshot,
} from '@/service/notifications';
import {
  ApiVehicle,
  UnauthorizedError,
  createVehicle,
  deleteVehicle,
  getMaintenanceHistory,
  getMe,
  getVehicles,
  updateDevTier,
  ApiUserProfile,
  updateServiceInterval,
  updateVehicle,
  updateVehicleMileage,
  updateVehicleUnit,
  ApiServiceAlert,
  ApiServiceInterval,
  DistanceUnit,
  MaintenanceSnapshot,
} from '@/service/api';

const SELECTED_VEHICLE_KEY = 'selectedVehicleId';
const DEFAULT_MAX_FREE_VEHICLES = 1;
const OAUTH_REDIRECT_URL = 'garagelog://auth/callback';

export type OAuthProvider = 'google' | 'apple';

export type PaywallReason = 'vehicles' | 'pdf' | 'upgrade';

export interface AuthUser {
  id: string;
  email: string;
}

interface AppState {
  // i18n
  lang: Language;
  setLang: (lang: Language) => void;
  t: TranslationDict;
  toggleLang: () => void;

  // Auth
  user: AuthUser | null;
  isLoggedIn: boolean;
  authLoading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (
    email: string,
    password: string
  ) => Promise<{ needsEmailConfirmation: boolean }>;
  signInWithOAuth: (provider: OAuthProvider) => Promise<{ cancelled: boolean }>;
  logout: () => Promise<void>;

  // Subscription
  tier: SubscriptionTier;
  maxFreeVehicles: number;
  canAddVehicle: boolean;
  updateTier: (nextTier: SubscriptionTier) => Promise<void>;
  upgrade: () => Promise<void>;
  paywallVisible: boolean;
  paywallReason: PaywallReason;
  openPaywall: (reason?: PaywallReason) => void;
  closePaywall: () => void;

  // Vehicles and unit preference
  vehicles: Vehicle[];
  selectedVehicleId: string;
  selectVehicle: (id: string) => void;
  selectedVehicle: Vehicle | undefined;
  vehiclesLoaded: boolean;
  vehiclesError: boolean;
  addVehicle: (payload: {
    make: string;
    model: string;
    year: number;
    currentMileage: number;
    distanceUnit: DistanceUnit;
  }) => Promise<Vehicle>;
  editVehicle: (
    vehicleId: string,
    payload: { make: string; model: string; year: number }
  ) => Promise<Vehicle>;
  removeVehicle: (vehicleId: string) => Promise<void>;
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

  // Local notifications
  notificationPrefs: NotificationPrefs;
  notificationPermission: NotificationPermissionState;
  softPromptDismissed: boolean;
  enableNotifications: () => Promise<{ granted: boolean; canAskAgain: boolean }>;
  updateNotificationPrefs: (partial: Partial<NotificationPrefs>) => Promise<void>;
  dismissNotificationSoftPrompt: () => Promise<void>;
  refreshNotificationPermission: () => Promise<void>;
  markOdometerActivity: () => Promise<void>;
  // Incremented by notification taps; HomeScreen consumes it to open MaintenanceAlertsModal
  pendingAlertsModalRequest: number;
  requestAlertsModal: () => void;
  consumeAlertsModalRequest: () => void;
}

const UNKNOWN_PERMISSION: NotificationPermissionState = {
  granted: false,
  canAskAgain: true,
  status: 'undetermined',
};

const AppContext = createContext<AppState | undefined>(undefined);

function mapVehicle(vehicle: ApiVehicle): Vehicle {
  return {
    id: vehicle.id,
    make: vehicle.make,
    modelName: vehicle.model,
    year: vehicle.year,
    name: `${vehicle.make} ${vehicle.model}`,
    model: `${vehicle.make} ${vehicle.model} ${vehicle.year}`,
    plate: '',
    mileage: vehicle.currentMileage,
    emoji: '🚗',
    distanceUnit: vehicle.distanceUnit === 'km' ? 'km' : 'mi',
  };
}

function toAuthUser(session: Session | null): AuthUser | null {
  if (!session?.user) return null;
  return { id: session.user.id, email: session.user.email ?? '' };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Language>('es');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [tier, setTier] = useState<SubscriptionTier>('free');
  const [maxFreeVehicles, setMaxFreeVehicles] = useState(DEFAULT_MAX_FREE_VEHICLES);
  const [paywallVisible, setPaywallVisible] = useState(false);
  const [paywallReason, setPaywallReason] = useState<PaywallReason>('upgrade');
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vehiclesLoaded, setVehiclesLoaded] = useState(false);
  const [vehiclesError, setVehiclesError] = useState(false);
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [distanceUnit, setDistanceUnit] = useState<DistanceUnit>('mi');
  const [records, setRecords] = useState<MaintenanceRecord[]>([]);
  const [intervals, setIntervals] = useState<ApiServiceInterval[]>([]);
  const [alerts, setAlerts] = useState<ApiServiceAlert[]>([]);
  const [nextAlert, setNextAlert] = useState<ApiServiceAlert | null>(null);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [notificationPrefs, setNotificationPrefs] =
    useState<NotificationPrefs>(DEFAULT_NOTIFICATION_PREFS);
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionState>(UNKNOWN_PERMISSION);
  // Starts hidden so the soft prompt never flashes before storage has been read
  const [softPromptDismissed, setSoftPromptDismissed] = useState(true);
  const [pendingAlertsModalRequest, setPendingAlertsModalRequest] = useState(0);
  // Bumped after background multi-vehicle alert prefetches finish so reminders reconcile
  const [snapshotSyncVersion, setSnapshotSyncVersion] = useState(0);

  // Incremented on every fetch, selection change, and reset so stale responses are ignored
  const requestIdRef = useRef(0);
  // Incremented on logout/reset so in-flight background prefetches are discarded
  const sessionEpochRef = useRef(0);
  // Tracks which vehicle IDs have already cached their notification alerts in this session
  const hydratedSnapshotsRef = useRef<Set<string>>(new Set());
  // Mirrors selectedVehicleId for async callbacks that must not close over stale state
  const selectedIdRef = useRef('');

  const toggleLang = useCallback(() => {
    setLang(prev => (prev === 'es' ? 'en' : 'es'));
  }, []);

  const applyProfile = useCallback((profile: ApiUserProfile) => {
    setTier(profile.subscriptionTier === 'premium' ? 'premium' : 'free');
    setMaxFreeVehicles(profile.limits?.maxFreeVehicles ?? DEFAULT_MAX_FREE_VEHICLES);
  }, []);

  const openPaywall = useCallback((reason: PaywallReason = 'upgrade') => {
    setPaywallReason(reason);
    setPaywallVisible(true);
  }, []);

  const closePaywall = useCallback(() => setPaywallVisible(false), []);

  const clearMaintenanceData = useCallback(() => {
    setRecords([]);
    setIntervals([]);
    setAlerts([]);
    setNextAlert(null);
  }, []);

  // Drops every piece of user-specific state (used on logout and session loss)
  const resetUserData = useCallback(() => {
    requestIdRef.current += 1;
    sessionEpochRef.current += 1;
    hydratedSnapshotsRef.current.clear();
    selectedIdRef.current = '';
    setVehicles([]);
    setVehiclesLoaded(false);
    setVehiclesError(false);
    setTier('free');
    setMaxFreeVehicles(DEFAULT_MAX_FREE_VEHICLES);
    setPaywallVisible(false);
    setSelectedVehicleId('');
    clearMaintenanceData();
    setDistanceUnit('mi');
    setLoadingRecords(false);
    AsyncStorage.removeItem(SELECTED_VEHICLE_KEY).catch(() => {});
    // Scheduled reminders and cached alerts must never outlive the account that created them
    void clearAllUserNotifications();
  }, [clearMaintenanceData]);

  const logout = useCallback(async () => {
    try {
      // signOut reports network failures through `error` instead of throwing
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    } catch (error) {
      console.error('Sign out failed:', error);
      // Offline or server error: still clear the stored session on this device
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    }
    setUser(null);
    resetUserData();
  }, [resetUserData]);

  const handleSyncError = useCallback(
    (error: unknown, context: string): boolean => {
      if (error instanceof UnauthorizedError) {
        void logout();
        return true;
      }
      console.error(`${context}:`, error);
      return false;
    },
    [logout]
  );

  // Hydrate the persisted session and follow later auth changes
  useEffect(() => {
    let cancelled = false;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (cancelled) return;
        setUser(toAuthUser(data.session));
      })
      .catch(error => {
        console.error('Failed to read the stored session:', error);
      })
      .finally(() => {
        if (!cancelled) setAuthLoading(false);
      });

    const { data: subscription } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        const nextUser = toAuthUser(session);
        if (!nextUser) {
          setUser(null);
          resetUserData();
          return;
        }
        // Token refreshes keep the same identity: avoid re-triggering the vehicle sync
        setUser(prev =>
          prev && prev.id === nextUser.id && prev.email === nextUser.email
            ? prev
            : nextUser
        );
      }
    );

    return () => {
      cancelled = true;
      subscription.subscription.unsubscribe();
    };
  }, [resetUserData]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) throw error;

    // With email-enumeration protection Supabase answers an existing address with a
    // fake user that has no identities instead of an error
    if (data.user && (data.user.identities?.length ?? 0) === 0) {
      throw new Error('User already registered');
    }

    return { needsEmailConfirmation: !data.session };
  }, []);

  const signInWithOAuth = useCallback(async (provider: OAuthProvider) => {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: OAUTH_REDIRECT_URL,
        skipBrowserRedirect: true,
        ...(provider === 'google' ? { queryParams: { prompt: 'select_account' } } : {}),
      },
    });
    if (error) throw error;
    if (!data?.url) throw new Error('OAuth provider did not return an authorization URL');

    const result = await WebBrowser.openAuthSessionAsync(data.url, OAUTH_REDIRECT_URL);
    if (result.type !== 'success') return { cancelled: true };

    // Providers report results in the query string or in the hash fragment
    const [base, hash = ''] = result.url.split('#');
    const query = new URLSearchParams(base.split('?')[1] ?? '');
    const fragment = new URLSearchParams(hash);
    const getParam = (name: string) => query.get(name) ?? fragment.get(name);

    const callbackError = getParam('error_description') ?? getParam('error');
    if (callbackError) throw new Error(callbackError);

    const code = getParam('code');
    const accessToken = fragment.get('access_token');
    const refreshToken = fragment.get('refresh_token');

    if (code) {
      const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
      if (exchangeError) throw exchangeError;
    } else if (accessToken && refreshToken) {
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (sessionError) throw sessionError;
    } else {
      throw new Error('OAuth callback missing authorization code');
    }

    return { cancelled: false };
  }, []);

  const applySnapshot = useCallback((snapshot: MaintenanceSnapshot) => {
    const {
      vehicle,
      records: apiRecords,
      intervals: apiIntervals,
      alerts: apiAlerts,
      nextAlert: apiNextAlert,
    } = snapshot;

    const mappedVehicle = mapVehicle(vehicle);

    const mappedRecords: MaintenanceRecord[] = apiRecords.map(r => ({
      id: r.id,
      vehicleId: r.vehicleId,
      action: r.action,
      part: r.part,
      mileage: r.mileage,
      date: r.date,
    }));

    setVehicles(prev =>
      prev.some(v => v.id === mappedVehicle.id)
        ? prev.map(v => (v.id === mappedVehicle.id ? mappedVehicle : v))
        : [...prev, mappedVehicle]
    );
    setDistanceUnit(vehicle.distanceUnit === 'km' ? 'km' : 'mi');
    setRecords(mappedRecords);
    setIntervals(apiIntervals);
    setAlerts(apiAlerts);
    setNextAlert(apiNextAlert);
    hydratedSnapshotsRef.current.add(mappedVehicle.id);
    void saveVehicleSnapshot(mappedVehicle.id, {
      label: mappedVehicle.name,
      alerts: apiAlerts,
    });
  }, []);

  const loadSnapshot = useCallback(
    async (vehicleId: string) => {
      const requestId = ++requestIdRef.current;
      setLoadingRecords(true);
      try {
        const snapshot = await getMaintenanceHistory(vehicleId);
        if (requestId !== requestIdRef.current) return;
        applySnapshot(snapshot);
      } catch (error) {
        if (requestId !== requestIdRef.current) return;
        handleSyncError(error, 'Failed to sync with backend');
      } finally {
        if (requestId === requestIdRef.current) setLoadingRecords(false);
      }
    },
    [applySnapshot, handleSyncError]
  );

  const syncVehicles = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoadingRecords(true);
    setVehiclesError(false);
    // Only reached with no selected vehicle (first load or retry), so showing the
    // loader again cannot hide real data and avoids flashing the empty state mid-retry
    setVehiclesLoaded(false);
    try {
      // The plan comes from the backend too, so it stays in sync on sign-in and refresh
      const [apiVehicles, profile] = await Promise.all([getVehicles(), getMe()]);
      if (requestId !== requestIdRef.current) return;

      applyProfile(profile);
      const mapped = apiVehicles.map(mapVehicle);
      setVehicles(mapped);
      setVehiclesLoaded(true);

      if (mapped.length === 0) {
        selectedIdRef.current = '';
        setSelectedVehicleId('');
        clearMaintenanceData();
        setDistanceUnit('mi');
        setLoadingRecords(false);
        return;
      }

      const storedId = selectedIdRef.current
        ? selectedIdRef.current
        : await AsyncStorage.getItem(SELECTED_VEHICLE_KEY).catch(() => null);
      if (requestId !== requestIdRef.current) return;

      const target = mapped.find(v => v.id === storedId) ?? mapped[0];
      selectedIdRef.current = target.id;
      setSelectedVehicleId(target.id);
      setDistanceUnit(target.distanceUnit ?? 'mi');
      AsyncStorage.setItem(SELECTED_VEHICLE_KEY, target.id).catch(() => {});

      // loadSnapshot takes over the request counter and the loading flag
      await loadSnapshot(target.id);
    } catch (error) {
      if (requestId !== requestIdRef.current) return;
      // An unauthorized error logs out (which resets the flags); anything else must
      // surface as a retryable error instead of looking like an empty account
      if (!handleSyncError(error, 'Failed to load vehicles')) {
        setVehiclesError(true);
        setVehiclesLoaded(true);
      }
      setLoadingRecords(false);
    }
  }, [applyProfile, clearMaintenanceData, handleSyncError, loadSnapshot]);

  const updateTier = useCallback(
    async (nextTier: SubscriptionTier) => {
      try {
        const profile = await updateDevTier(nextTier);
        applyProfile(profile);
      } catch (error) {
        handleSyncError(error, 'Failed to update the subscription tier');
        throw error;
      }
    },
    [applyProfile, handleSyncError]
  );

  const upgrade = useCallback(() => updateTier('premium'), [updateTier]);

  // Fetch data only while a session exists; re-runs when a different user signs in
  const userId = user?.id ?? null;
  useEffect(() => {
    if (!userId) return;
    void syncVehicles();
  }, [userId, syncVehicles]);

  // Local notifications: prefs and permission are read from storage once on mount
  useEffect(() => {
    let cancelled = false;

    Promise.all([
      loadNotificationPrefs(),
      isNotificationPromptDismissed(),
      getNotificationPermissionState(),
    ])
      .then(([prefs, dismissed, permission]) => {
        if (cancelled) return;
        setNotificationPrefs(prefs);
        setSoftPromptDismissed(dismissed);
        setNotificationPermission(permission);
      })
      .catch(error => {
        console.error('Failed to load notification settings:', error);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const refreshNotificationPermission = useCallback(async () => {
    try {
      setNotificationPermission(await getNotificationPermissionState());
    } catch (error) {
      console.error('Failed to read notification permission:', error);
    }
  }, []);

  // Permission can change in the OS settings while the app is in the background
  useEffect(() => {
    const subscription = NativeAppState.addEventListener('change', nextState => {
      if (nextState === 'active') void refreshNotificationPermission();
    });
    return () => subscription.remove();
  }, [refreshNotificationPermission]);

  const updateNotificationPrefs = useCallback(
    async (partial: Partial<NotificationPrefs>) => {
      setNotificationPrefs(await saveNotificationPrefs(partial));
    },
    []
  );

  const enableNotifications = useCallback(async () => {
    const permission = await requestNotificationPermission();
    setNotificationPermission(permission);
    await dismissNotificationPrompt();
    setSoftPromptDismissed(true);
    // Stays enabled when denied, so granting access later in OS settings starts reminders without another tap
    await updateNotificationPrefs({ enabled: true });
    return { granted: permission.granted, canAskAgain: permission.canAskAgain };
  }, [updateNotificationPrefs]);

  const dismissNotificationSoftPrompt = useCallback(async () => {
    setSoftPromptDismissed(true);
    await dismissNotificationPrompt();
  }, []);

  const markOdometerActivity = useCallback(async () => {
    try {
      setNotificationPrefs(
        await saveNotificationPrefs({ lastOdometerActivityAt: new Date().toISOString() })
      );
    } catch (error) {
      console.error('Failed to record odometer activity:', error);
    }
  }, []);

  const requestAlertsModal = useCallback(() => {
    setPendingAlertsModalRequest(count => count + 1);
  }, []);

  const consumeAlertsModalRequest = useCallback(() => {
    setPendingAlertsModalRequest(0);
  }, []);

  const notificationsReady = userId !== null && vehiclesLoaded;

  // Prefetch alerts for non-active vehicles so multi-vehicle reminders are ready on sign-in
  useEffect(() => {
    if (
      !notificationsReady ||
      !selectedVehicleId ||
      !notificationPrefs.enabled ||
      !notificationPermission.granted ||
      vehicles.length <= 1
    ) {
      return;
    }

    const missing = vehicles.filter(
      v => v.id !== selectedVehicleId && !hydratedSnapshotsRef.current.has(v.id)
    );
    if (missing.length === 0) return;

    const epoch = sessionEpochRef.current;
    missing.forEach(v => hydratedSnapshotsRef.current.add(v.id));

    void Promise.all(
      missing.map(async vehicle => {
        try {
          const snapshot = await getMaintenanceHistory(vehicle.id);
          if (epoch !== sessionEpochRef.current) return;
          await saveVehicleSnapshot(snapshot.vehicle.id, {
            label: `${snapshot.vehicle.make} ${snapshot.vehicle.model}`,
            alerts: snapshot.alerts,
          });
          if (epoch === sessionEpochRef.current) {
            setSnapshotSyncVersion(count => count + 1);
          }
        } catch (error) {
          if (epoch !== sessionEpochRef.current) return;
          hydratedSnapshotsRef.current.delete(vehicle.id);
          handleSyncError(error, 'Failed to prefetch vehicle alerts for notifications');
        }
      })
    );
  }, [
    notificationsReady,
    selectedVehicleId,
    notificationPrefs.enabled,
    notificationPermission.granted,
    vehicles,
    handleSyncError,
  ]);

  // Rebuilds all reminders whenever anything that feeds them changes. Snapshot writes are
  // queued before the vehicles state update, so the reconcile always sees fresh alerts.
  useEffect(() => {
    if (!notificationsReady) return;
    void reconcileNotifications(lang, vehicles);
  }, [
    notificationsReady,
    lang,
    vehicles,
    notificationPrefs,
    notificationPermission.granted,
    snapshotSyncVersion,
  ]);

  const selectVehicle = useCallback(
    (id: string) => {
      if (id === selectedIdRef.current) return;

      selectedIdRef.current = id;
      setSelectedVehicleId(id);
      AsyncStorage.setItem(SELECTED_VEHICLE_KEY, id).catch(() => {});

      // Hide the previous vehicle's data while the new snapshot loads
      clearMaintenanceData();
      const known = vehicles.find(v => v.id === id);
      if (known?.distanceUnit) setDistanceUnit(known.distanceUnit);

      void loadSnapshot(id);
    },
    [clearMaintenanceData, loadSnapshot, vehicles]
  );

  // Makes a vehicle the active one and loads its maintenance snapshot
  const activateVehicle = useCallback(
    (vehicle: Vehicle) => {
      selectedIdRef.current = vehicle.id;
      setSelectedVehicleId(vehicle.id);
      setDistanceUnit(vehicle.distanceUnit ?? 'mi');
      AsyncStorage.setItem(SELECTED_VEHICLE_KEY, vehicle.id).catch(() => {});
      clearMaintenanceData();
      void loadSnapshot(vehicle.id);
    },
    [clearMaintenanceData, loadSnapshot]
  );

  const addVehicle = useCallback<AppState['addVehicle']>(
    async payload => {
      try {
        const created = await createVehicle(payload);
        const mapped = mapVehicle(created);
        setVehicles(prev => [...prev.filter(v => v.id !== mapped.id), mapped]);
        setVehiclesLoaded(true);
        setVehiclesError(false);
        activateVehicle(mapped);
        return mapped;
      } catch (error) {
        handleSyncError(error, 'Failed to create vehicle');
        throw error;
      }
    },
    [activateVehicle, handleSyncError]
  );

  const editVehicle = useCallback<AppState['editVehicle']>(
    async (vehicleId, payload) => {
      try {
        const updated = mapVehicle(await updateVehicle(vehicleId, payload));
        // Odometer and unit are managed elsewhere: keep what the app already has
        const keepLocal = (existing: Vehicle): Vehicle => ({
          ...updated,
          mileage: existing.mileage,
          distanceUnit: existing.distanceUnit,
        });
        setVehicles(prev => prev.map(v => (v.id === vehicleId ? keepLocal(v) : v)));
        const current = vehicles.find(v => v.id === vehicleId);
        return current ? keepLocal(current) : updated;
      } catch (error) {
        handleSyncError(error, 'Failed to update vehicle');
        throw error;
      }
    },
    [handleSyncError, vehicles]
  );

  const removeVehicle = useCallback(
    async (vehicleId: string) => {
      try {
        await deleteVehicle(vehicleId);
      } catch (error) {
        handleSyncError(error, 'Failed to delete vehicle');
        throw error;
      }

      hydratedSnapshotsRef.current.delete(vehicleId);
      void removeVehicleSnapshot(vehicleId);
      const remaining = vehicles.filter(v => v.id !== vehicleId);
      setVehicles(prev => prev.filter(v => v.id !== vehicleId));

      if (selectedIdRef.current !== vehicleId) return;

      if (remaining.length > 0) {
        activateVehicle(remaining[0]);
        return;
      }

      // Last vehicle gone: drop the selection and invalidate any in-flight snapshot
      requestIdRef.current += 1;
      selectedIdRef.current = '';
      setSelectedVehicleId('');
      AsyncStorage.removeItem(SELECTED_VEHICLE_KEY).catch(() => {});
      clearMaintenanceData();
      setDistanceUnit('mi');
      setLoadingRecords(false);
    },
    [activateVehicle, clearMaintenanceData, handleSyncError, vehicles]
  );

  const refreshMaintenance = useCallback(async () => {
    if (!selectedIdRef.current) {
      await syncVehicles();
      return;
    }
    await loadSnapshot(selectedIdRef.current);
  }, [loadSnapshot, syncVehicles]);

  const updateMileage = useCallback(
    async (mileage: number) => {
      const vehicleId = selectedIdRef.current;
      if (!vehicleId) return;

      try {
        const { vehicle, alerts: updatedAlerts, nextAlert: updatedNext } =
          await updateVehicleMileage(vehicleId, mileage);

        setVehicles(prev =>
          prev.map(v =>
            v.id === vehicle.id ? { ...v, mileage: vehicle.currentMileage } : v
          )
        );
        if (selectedIdRef.current === vehicle.id) {
          setAlerts(updatedAlerts);
          setNextAlert(updatedNext);
          void saveVehicleSnapshot(vehicle.id, {
            label: `${vehicle.make} ${vehicle.model}`,
            alerts: updatedAlerts,
          });
        }
        void markOdometerActivity();
      } catch (error) {
        handleSyncError(error, 'Failed to update mileage');
        throw error;
      }
    },
    [handleSyncError, markOdometerActivity]
  );

  const changeDistanceUnit = useCallback(
    async (unit: DistanceUnit) => {
      const vehicleId = selectedIdRef.current;
      if (!vehicleId || unit === distanceUnit) return;

      try {
        const snapshot = await updateVehicleUnit(vehicleId, unit, true);
        if (selectedIdRef.current === snapshot.vehicle.id) {
          applySnapshot(snapshot);
        }
      } catch (error) {
        handleSyncError(error, 'Failed to update distance unit');
        throw error;
      }
    },
    [distanceUnit, applySnapshot, handleSyncError]
  );

  const saveInterval = useCallback(
    async (part: string, mileageInterval: number, monthsInterval: number) => {
      const vehicleId = selectedIdRef.current;
      if (!vehicleId) return;

      try {
        await updateServiceInterval(vehicleId, {
          part,
          mileageInterval,
          monthsInterval,
        });
      } catch (error) {
        handleSyncError(error, 'Failed to save service interval');
        throw error;
      }
      await loadSnapshot(vehicleId);
    },
    [handleSyncError, loadSnapshot]
  );

  const selectedVehicle = vehicles.find(v => v.id === selectedVehicleId);

  const value: AppState = {
    lang,
    setLang,
    t: translations[lang],
    toggleLang,
    user,
    isLoggedIn: user !== null,
    authLoading,
    signIn,
    signUp,
    signInWithOAuth,
    logout,
    tier,
    maxFreeVehicles,
    canAddVehicle: tier === 'premium' || vehicles.length < maxFreeVehicles,
    updateTier,
    upgrade,
    paywallVisible,
    paywallReason,
    openPaywall,
    closePaywall,
    vehicles,
    selectedVehicleId,
    selectVehicle,
    selectedVehicle,
    vehiclesLoaded,
    vehiclesError,
    addVehicle,
    editVehicle,
    removeVehicle,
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
    notificationPrefs,
    notificationPermission,
    softPromptDismissed,
    enableNotifications,
    updateNotificationPrefs,
    dismissNotificationSoftPrompt,
    refreshNotificationPermission,
    markOdometerActivity,
    pendingAlertsModalRequest,
    requestAlertsModal,
    consumeAlertsModalRequest,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}