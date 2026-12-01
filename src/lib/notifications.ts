import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

export interface AlertNotificationPayload {
  title: string;
  body: string;
  id?: number;
  extra?: Record<string, unknown>;
  /** Stable identity for the event; defaults to title+body */
  dedupeKey?: string;
}

// Track sent alerts to prevent notification spam. Persisted so relaunching the app
// doesn't re-notify the same events; entries older than 3 days are pruned.
const STORE_KEY = 'screener_sent_notifications';
const sentAlertKeys = new Map<string, number>();

function loadSent() {
  if (typeof window === 'undefined' || sentAlertKeys.size > 0) return;
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') as Record<string, number>;
    const cutoff = Date.now() - 3 * 24 * 60 * 60 * 1000;
    Object.entries(raw).forEach(([k, t]) => t > cutoff && sentAlertKeys.set(k, t));
  } catch {}
}

function saveSent() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(Object.fromEntries(sentAlertKeys)));
  } catch {}
}

/**
 * Requests permission for notifications across Web and Native Android
 */
export async function requestNotificationPermission(): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  try {
    if (Capacitor.isNativePlatform()) {
      const status = await LocalNotifications.checkPermissions();
      if (status.display === 'granted') {
        return true;
      }
      const request = await LocalNotifications.requestPermissions();
      return request.display === 'granted';
    } else if ('Notification' in window) {
      if (Notification.permission === 'granted') {
        return true;
      }
      if (Notification.permission !== 'denied') {
        const perm = await Notification.requestPermission();
        return perm === 'granted';
      }
    }
  } catch (err) {
    console.warn('Error requesting notification permission:', err);
  }
  return false;
}

/**
 * Triggers a local/native notification when a price target or market anomaly occurs
 */
export async function sendAlertNotification({
  title,
  body,
  id,
  extra,
  dedupeKey,
}: AlertNotificationPayload): Promise<void> {
  if (typeof window === 'undefined') return;

  loadSent();
  const alertDedupeKey = dedupeKey || `${title}_${body}`;
  if (sentAlertKeys.has(alertDedupeKey)) {
    return; // Already notified recently
  }
  sentAlertKeys.set(alertDedupeKey, Date.now());
  saveSent();

  // Android notification IDs must fit in a 32-bit int
  const notifId = id || Math.floor(Math.random() * 2_000_000_000) + 1;

  try {
    if (Capacitor.isNativePlatform()) {
      await LocalNotifications.schedule({
        notifications: [
          {
            id: notifId,
            title,
            body,
            schedule: { at: new Date(Date.now() + 100) },
            extra,
            sound: undefined,
          },
        ],
      });
    } else if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(title, {
        body,
        icon: '/favicon.ico',
        tag: alertDedupeKey,
      });
    }
  } catch (err) {
    console.warn('Failed to fire notification:', err);
  }
}
