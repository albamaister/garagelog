import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { Language } from '@/types';
import { ApiServiceAlert } from '@/service/api';
import { translations } from '@/constants/translations';
import { formatPart } from '@/utils/formatMaintenance';

export interface NotificationPrefs {
  enabled: boolean;
  odometerIntervalDays: 0 | 14 | 30;
  preventiveAlertsEnabled: boolean;
  lastOdometerActivityAt: string | null;
}

export interface NotificationSnapshot {
  label: string;
  alerts: ApiServiceAlert[];
}

export interface NotificationPermissionState {
  granted: boolean;
  canAskAgain: boolean;
  status: string;
}

export interface NotificationVehicle {
  id: string;
  name: string;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  enabled: false,
  odometerIntervalDays: 30,
  preventiveAlertsEnabled: true,
  lastOdometerActivityAt: null,
};

const PREFS_KEY = 'garagelog_notification_prefs';
const SNAPSHOTS_KEY = 'garagelog_notification_snapshots';
const PROMPT_DISMISSED_KEY = 'garagelog_notif_prompt_dismissed';

const IDENTIFIER_PREFIX = 'garagelog:';
const ODOMETER_CHANNEL = 'odometer-reminders';
const ALERT_CHANNEL = 'maintenance-alerts';
// iOS silently drops notifications beyond 64 scheduled, so stay well below that
const MAX_SCHEDULED = 45;
const ODOMETER_SLOTS = 3;
const ODOMETER_HOUR = 10;
const ALERT_HOUR = 9;
const SOON_WINDOW_DAYS = 14;
// Triggers closer than this are skipped so they never fire immediately on schedule
const MIN_LEAD_MS = 60 * 1000;

interface PlannedNotification {
  identifier: string;
  date: Date;
  title: string;
  body: string;
  channelId: string;
  data: Record<string, unknown>;
}

// Every scheduling, cancelling, and storage write runs one at a time through this chain
let queueTail: Promise<void> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = queueTail.then(task);
  queueTail = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export function isGarageLogNotification(identifier: string): boolean {
  return identifier.startsWith(IDENTIFIER_PREFIX);
}

export function configureNotifications(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });

  if (Platform.OS !== 'android') return;

  void Notifications.setNotificationChannelAsync(ODOMETER_CHANNEL, {
    name: 'Odometer reminders',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  void Notifications.setNotificationChannelAsync(ALERT_CHANNEL, {
    name: 'Maintenance alerts',
    importance: Notifications.AndroidImportance.HIGH,
  });
}

export async function getNotificationPermissionState(): Promise<NotificationPermissionState> {
  const response = await Notifications.getPermissionsAsync();
  return { granted: response.granted, canAskAgain: response.canAskAgain, status: response.status };
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  const response = await Notifications.requestPermissionsAsync();
  return { granted: response.granted, canAskAgain: response.canAskAgain, status: response.status };
}

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export async function loadNotificationPrefs(): Promise<NotificationPrefs> {
  const stored = await readJson<Partial<NotificationPrefs>>(PREFS_KEY, {});
  return { ...DEFAULT_NOTIFICATION_PREFS, ...stored };
}

async function loadNotificationSnapshots(): Promise<Record<string, NotificationSnapshot>> {
  return readJson<Record<string, NotificationSnapshot>>(SNAPSHOTS_KEY, {});
}

export async function isNotificationPromptDismissed(): Promise<boolean> {
  const value = await AsyncStorage.getItem(PROMPT_DISMISSED_KEY).catch(() => null);
  return value === 'true';
}

export async function dismissNotificationPrompt(): Promise<void> {
  await AsyncStorage.setItem(PROMPT_DISMISSED_KEY, 'true');
}

export function saveNotificationPrefs(
  patch: Partial<NotificationPrefs>
): Promise<NotificationPrefs> {
  return enqueue(async () => {
    const next = { ...(await loadNotificationPrefs()), ...patch };
    await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(next));
    return next;
  });
}

export function saveVehicleSnapshot(
  vehicleId: string,
  snapshot: NotificationSnapshot
): Promise<void> {
  return enqueue(async () => {
    try {
      const snapshots = await loadNotificationSnapshots();
      snapshots[vehicleId] = snapshot;
      await AsyncStorage.setItem(SNAPSHOTS_KEY, JSON.stringify(snapshots));
    } catch (error) {
      console.warn('Failed to save notification snapshot:', error);
    }
  });
}

export function removeVehicleSnapshot(vehicleId: string): Promise<void> {
  return enqueue(async () => {
    try {
      const snapshots = await loadNotificationSnapshots();
      delete snapshots[vehicleId];
      await AsyncStorage.setItem(SNAPSHOTS_KEY, JSON.stringify(snapshots));
    } catch (error) {
      console.warn('Failed to remove notification snapshot:', error);
    }
  });
}

// Drops every GarageLog notification and cached snapshot (sign-out or session loss)
export function clearAllUserNotifications(): Promise<void> {
  return enqueue(async () => {
    try {
      await AsyncStorage.removeItem(SNAPSHOTS_KEY);
      await Notifications.cancelAllScheduledNotificationsAsync();
    } catch (error) {
      console.warn('Failed to clear notifications:', error);
    }
  });
}

function fill(template: string, values: Record<string, string>): string {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replace(`{${key}}`, value),
    template
  );
}

function odometerSlots(
  anchor: Date,
  intervalDays: number,
  now: number
): { index: number; date: Date }[] {
  const slots: { index: number; date: Date }[] = [];
  for (let index = 1; index <= ODOMETER_SLOTS; index += 1) {
    // Date handles month and year overflow when adding days
    const date = new Date(
      anchor.getFullYear(),
      anchor.getMonth(),
      anchor.getDate() + index * intervalDays,
      ODOMETER_HOUR
    );
    if (date.getTime() > now) slots.push({ index, date });
  }
  return slots;
}

function planOdometerReminders(
  prefs: NotificationPrefs,
  vehicles: NotificationVehicle[],
  lang: Language,
  now: number
): PlannedNotification[] {
  if (prefs.odometerIntervalDays === 0 || vehicles.length === 0) return [];

  const copy = translations[lang].notifications;
  // One vehicle gets a named reminder; several vehicles get a single consolidated one
  const single = vehicles.length === 1 ? vehicles[0] : null;
  const body = single
    ? fill(copy.odometerSingle, { vehicle: single.name })
    : copy.odometerMulti;

  const lastActivity = prefs.lastOdometerActivityAt
    ? new Date(prefs.lastOdometerActivityAt)
    : new Date(now);
  const anchor = Number.isNaN(lastActivity.getTime()) ? new Date(now) : lastActivity;

  let slots = odometerSlots(anchor, prefs.odometerIntervalDays, now);
  // Every cycle is in the past (app unused for a long time): restart the clock from today
  if (slots.length === 0) {
    slots = odometerSlots(new Date(now), prefs.odometerIntervalDays, now);
  }

  return slots.map(({ index, date }) => ({
    identifier: `${IDENTIFIER_PREFIX}odometer:${index}`,
    date,
    title: 'GarageLog',
    body,
    channelId: ODOMETER_CHANNEL,
    data: { type: 'odometer', vehicleId: single?.id ?? null },
  }));
}

function planPreventiveAlerts(
  vehicles: NotificationVehicle[],
  snapshots: Record<string, NotificationSnapshot>,
  lang: Language,
  now: number
): PlannedNotification[] {
  const copy = translations[lang].notifications;
  const planned: PlannedNotification[] = [];
  const seen = new Set<string>();

  for (const vehicle of vehicles) {
    const snapshot = snapshots[vehicle.id];
    if (!snapshot) continue;

    for (const alert of snapshot.alerts) {
      // Overdue items already need attention now; untracked items have no due date
      if (alert.status === 'untracked' || alert.status === 'overdue' || !alert.nextDueDate) {
        continue;
      }

      const dueAt = new Date(alert.nextDueDate);
      if (Number.isNaN(dueAt.getTime())) continue;

      const year = dueAt.getFullYear();
      const month = dueAt.getMonth();
      const day = dueAt.getDate();
      const partLabel = formatPart(alert.part, lang);
      const partSlug = alert.part.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');

      const candidates = [
        {
          kind: 'soon',
          date: new Date(year, month, day - SOON_WINDOW_DAYS, ALERT_HOUR),
          title: fill(copy.alertSoonTitle, { part: partLabel }),
          body: fill(copy.alertSoonBody, {
            vehicle: vehicle.name,
            part: partLabel,
            days: String(SOON_WINDOW_DAYS),
          }),
        },
        {
          kind: 'due',
          date: new Date(year, month, day, ALERT_HOUR),
          title: fill(copy.alertDueTitle, { part: partLabel }),
          body: fill(copy.alertDueBody, { vehicle: vehicle.name, part: partLabel }),
        },
      ];

      for (const candidate of candidates) {
        if (candidate.date.getTime() <= now + MIN_LEAD_MS) continue;

        const identifier = `${IDENTIFIER_PREFIX}alert:${vehicle.id}:${partSlug}:${candidate.kind}`;
        if (seen.has(identifier)) continue;
        seen.add(identifier);

        planned.push({
          identifier,
          date: candidate.date,
          title: candidate.title,
          body: candidate.body,
          channelId: ALERT_CHANNEL,
          data: { type: 'maintenance_alert', vehicleId: vehicle.id, part: alert.part },
        });
      }
    }
  }

  return planned.sort((a, b) => a.date.getTime() - b.date.getTime());
}

async function cancelGarageLogNotifications(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter(request => isGarageLogNotification(request.identifier))
      .map(request => Notifications.cancelScheduledNotificationAsync(request.identifier))
  );
}

async function applyNotificationSchedule(
  lang: Language,
  vehicles: NotificationVehicle[]
): Promise<void> {
  const [prefs, snapshots, permission] = await Promise.all([
    loadNotificationPrefs(),
    loadNotificationSnapshots(),
    getNotificationPermissionState(),
  ]);

  // Always rebuild from scratch so edits, language switches, and deletions never leave stale entries
  await cancelGarageLogNotifications();
  if (!prefs.enabled || !permission.granted) return;

  const now = Date.now();
  const odometer = planOdometerReminders(prefs, vehicles, lang, now);
  const alerts = prefs.preventiveAlertsEnabled
    ? planPreventiveAlerts(vehicles, snapshots, lang, now)
    : [];
  const plan = [...odometer, ...alerts.slice(0, MAX_SCHEDULED - odometer.length)];

  for (const item of plan) {
    try {
      await Notifications.scheduleNotificationAsync({
        identifier: item.identifier,
        content: { title: item.title, body: item.body, data: item.data },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: item.date,
          channelId: item.channelId,
        },
      });
    } catch (error) {
      console.warn(`Failed to schedule ${item.identifier}:`, error);
    }
  }
}

// Rebuilds every GarageLog notification from the stored prefs, snapshots, and OS permission
export function reconcileNotifications(
  lang: Language,
  vehicles: NotificationVehicle[]
): Promise<void> {
  return enqueue(async () => {
    try {
      await applyNotificationSchedule(lang, vehicles);
    } catch (error) {
      console.warn('Failed to reconcile notifications:', error);
    }
  });
}

// Development only: fires a single notification 5 seconds from now
export function scheduleTestNotification(
  lang: Language,
  vehicleId?: string
): Promise<string | null> {
  if (!__DEV__) return Promise.resolve(null);

  return enqueue(() =>
    Notifications.scheduleNotificationAsync({
      identifier: `${IDENTIFIER_PREFIX}test:${Date.now()}`,
      content: {
        title: 'GarageLog',
        body: translations[lang].notifications.testBody,
        data: { type: 'test', vehicleId: vehicleId ?? null },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 5,
        channelId: ALERT_CHANNEL,
      },
    })
  );
}

export function getTriggerTime(trigger: Notifications.NotificationTrigger): number {
  const value = (trigger as { value?: unknown } | null)?.value;
  return typeof value === 'number' ? value : Number.POSITIVE_INFINITY;
}

// Development only: GarageLog requests sorted by their next trigger
export function getScheduledGarageLogNotifications(): Promise<Notifications.NotificationRequest[]> {
  return enqueue(async () => {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    return scheduled
      .filter(request => isGarageLogNotification(request.identifier))
      .sort((a, b) => getTriggerTime(a.trigger) - getTriggerTime(b.trigger));
  });
}
