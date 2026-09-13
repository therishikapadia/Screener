import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

export interface AlertNotificationPayload {
  title: string;
  body: string;
  id?: number;
  extra?: Record<string, any>;
}

// Track sent alerts in current session to prevent notification spam
const sentAlertKeys = new Set<string>();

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
}: AlertNotificationPayload): Promise<void> {
  if (typeof window === 'undefined') return;

  const alertDedupeKey = `${title}_${body}`;
  if (sentAlertKeys.has(alertDedupeKey)) {
    return; // Already notified in this session
  }
  sentAlertKeys.add(alertDedupeKey);

  const notifId = id || Math.floor(Math.random() * 1000000) + 1;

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
