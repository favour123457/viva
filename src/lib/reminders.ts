/**
 * Phone reminders before vivas and class events (expo-notifications, LOCAL notifications only, no push server).
 *
 * The notifications native module is only in builds made after it was added (EAS build). Older dev builds don't have
 * it, so the package is required lazily and `hasReminders` tells screens whether to offer the feature.
 * Android may deliver a few minutes late without the exact-alarm permission ("best effort"), which is fine here.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';

export const hasReminders = requireOptionalNativeModule('ExpoNotificationScheduler') != null;

type NotificationsModule = typeof import('expo-notifications');
let mod: NotificationsModule | null = null;
function notifications(): NotificationsModule | null {
  if (!hasReminders) return null;
  if (!mod) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('expo-notifications') as NotificationsModule;
    // show reminders even while Viva is open
    mod.setNotificationHandler({
      handleNotification: async () => ({ shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
    });
  }
  return mod;
}

const CHANNEL = 'reminders';
const MINUTES_KEY = 'viva.reminders.minutes';
const SCHEDULED_KEY = 'viva.reminders.scheduled'; // { [itemKey]: notificationId }

export const REMINDER_CHOICES = [0, 10, 30, 60, 1440]; // 0 = off, 1440 = a day before
export const reminderLabel = (m: number) => (m === 0 ? 'Off' : m === 1440 ? '1 day' : m === 60 ? '1 hour' : `${m} min`);

export async function getReminderMinutes(): Promise<number> {
  try {
    const v = await AsyncStorage.getItem(MINUTES_KEY);
    return v == null ? 30 : Number(v);
  } catch {
    return 30;
  }
}

/** Android 13+: the permission prompt only appears after a channel exists, so create it first. */
async function ensurePermission(n: NotificationsModule): Promise<boolean> {
  await n.setNotificationChannelAsync(CHANNEL, { name: 'Viva reminders', importance: n.AndroidImportance.HIGH });
  const current = await n.getPermissionsAsync();
  if (current.granted) return true;
  const asked = await n.requestPermissionsAsync();
  return asked.granted;
}

export type ReminderItem = { key: string; title: string; body: string; at: Date };

/**
 * Make the phone's scheduled reminders match `items`: cancels the ones Viva scheduled before, then schedules one per
 * item `minutes` before its time (skipping anything already past). Returns how many were scheduled.
 */
export async function syncReminders(items: ReminderItem[], minutes: number): Promise<{ scheduled: number; allowed: boolean }> {
  const n = notifications();
  if (!n) return { scheduled: 0, allowed: false };
  let previous: Record<string, string> = {};
  try {
    previous = JSON.parse((await AsyncStorage.getItem(SCHEDULED_KEY)) ?? '{}');
  } catch {
    previous = {};
  }
  await Promise.all(Object.values(previous).map((id) => n.cancelScheduledNotificationAsync(id).catch(() => {})));

  const next: Record<string, string> = {};
  let allowed = true;
  if (minutes > 0) {
    allowed = await ensurePermission(n);
    if (allowed) {
      for (const it of items) {
        const when = new Date(it.at.getTime() - minutes * 60_000);
        if (when.getTime() <= Date.now() + 5_000) continue;
        next[it.key] = await n.scheduleNotificationAsync({
          content: { title: it.title, body: it.body, data: { key: it.key } },
          trigger: { type: n.SchedulableTriggerInputTypes.DATE, date: when, channelId: CHANNEL },
        });
      }
    }
  }
  await AsyncStorage.setItem(SCHEDULED_KEY, JSON.stringify(next)).catch(() => {});
  await AsyncStorage.setItem(MINUTES_KEY, String(minutes)).catch(() => {});
  return { scheduled: Object.keys(next).length, allowed };
}
