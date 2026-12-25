import { getMessaging, getToken, deleteToken, onMessage } from 'firebase/messaging';
import { getApp } from 'firebase/app';
import { auth, getMessagingServiceWorkerUrl, onAuth } from './firebase';
import { apiClient } from './api';
import { toast } from '../utils/helpers';
import { canonicalTimeZone } from '../utils/timezone';
import { GAME_CONFIG } from '../constants/config';

const VAPID_KEY_STORAGE = GAME_CONFIG.STORAGE_KEYS.FCM_TOKEN;
const NOTIFY_ENABLED_KEY = GAME_CONFIG.STORAGE_KEYS.NOTIFY_ENABLED;
const NOTIFY_TIME_KEY = GAME_CONFIG.STORAGE_KEYS.NOTIFY_TIME;
const VAPID_PUBLIC_KEY = import.meta.env.VITE_FIREBASE_VAPID_KEY;
const DEFAULT_REMINDER_TIME = '09:00';
const REMINDER_TIME_RE = /^([01]\d|2[0-3]):(00|15|30|45)$/;

let messaging: ReturnType<typeof getMessaging> | null = null;

function getMessagingInstance() {
  if (!messaging) {
    try {
      messaging = getMessaging(getApp());
    } catch (e) {
      console.error('FCM: Failed to init messaging', e);
    }
  }
  return messaging;
}

function getLocalTimeZone(): string {
  try {
    return canonicalTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  } catch {
    return 'UTC';
  }
}

function syncReminderTimeInput(time?: string): void {
  const input = document.getElementById('notifyTime') as HTMLInputElement | null;
  if (input) {
    input.value = time || localStorage.getItem(NOTIFY_TIME_KEY) || DEFAULT_REMINDER_TIME;
  }
}

const Notifications = {
  async init(): Promise<void> {
    const msg = getMessagingInstance();
    if (!msg) return;

    onMessage(msg, (payload) => {
      const title = payload.notification?.title || payload.data?.title || 'Слово Живе';
      const body = payload.notification?.body || payload.data?.body || '';
      toast(`${title}: ${body}`);
    });

    // Load the saved reminder time from the server and re-sync the stored FCM
    // token (e.g. if a previous subscribe request failed due to network/CORS).
    onAuth(async (user) => {
      if (!user) return;

      try {
        const status = await apiClient.notifications.status();
        if (status.reminderTime && REMINDER_TIME_RE.test(status.reminderTime)) {
          localStorage.setItem(NOTIFY_TIME_KEY, status.reminderTime);
          syncReminderTimeInput(status.reminderTime);
        }
      } catch (e) {
        console.error('FCM: Failed to load notification settings', e);
      }

      const token = localStorage.getItem(VAPID_KEY_STORAGE);
      if (!this.isEnabled() || !token) return;

      try {
        await apiClient.notifications.subscribe(
          token,
          navigator.userAgent,
          this.getReminderTime(),
          getLocalTimeZone()
        );
      } catch (e) {
        console.error('FCM: Failed to sync subscription', e);
      }
    });

    // Clear stale enabled flag when notification permission was revoked/reset.
    if (localStorage.getItem(NOTIFY_ENABLED_KEY) === '1' && !this.isEnabled()) {
      localStorage.setItem(NOTIFY_ENABLED_KEY, '0');
    }
  },

  isSupported(): boolean {
    return 'Notification' in window && 'serviceWorker' in navigator;
  },

  isEnabled(): boolean {
    return (
      localStorage.getItem(NOTIFY_ENABLED_KEY) === '1' &&
      this.isSupported() &&
      Notification.permission === 'granted' &&
      Boolean(localStorage.getItem(VAPID_KEY_STORAGE))
    );
  },

  getPermissionState(): string {
    if (!this.isSupported()) return 'unsupported';
    return Notification.permission;
  },

  getLocalTimeZone(): string {
    return getLocalTimeZone();
  },

  getReminderTime(): string {
    const saved = localStorage.getItem(NOTIFY_TIME_KEY);
    return saved && REMINDER_TIME_RE.test(saved) ? saved : DEFAULT_REMINDER_TIME;
  },

  async setReminderTime(time: string): Promise<boolean> {
    if (!REMINDER_TIME_RE.test(time)) {
      toast('Оберіть час із кроком 15 хвилин');
      return false;
    }

    const previous = this.getReminderTime();
    if (time === previous) return true;

    localStorage.setItem(NOTIFY_TIME_KEY, time);

    if (this.isEnabled() && auth.currentUser) {
      const token = localStorage.getItem(VAPID_KEY_STORAGE);
      if (token) {
        try {
          await apiClient.notifications.subscribe(
            token,
            navigator.userAgent,
            time,
            getLocalTimeZone()
          );
        } catch (e) {
          console.error('FCM: Failed to update reminder time', e);
          localStorage.setItem(NOTIFY_TIME_KEY, previous);
          toast('Не вдалося зберегти час нагадування');
          return false;
        }
      }
    }

    toast(`Час нагадування: ${time}`);
    return true;
  },

  async subscribe(): Promise<boolean> {
    if (!this.isSupported()) {
      toast('Ваш браузер не підтримує сповіщення');
      return false;
    }

    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        toast('Сповіщення заблоковані в налаштуваннях браузера');
        return false;
      }

      const msg = getMessagingInstance();
      if (!msg) return false;

      if (!VAPID_PUBLIC_KEY) {
        console.error('FCM: VITE_FIREBASE_VAPID_KEY is not configured');
        toast('Сповіщення не налаштовані');
        return false;
      }

      await navigator.serviceWorker.register(getMessagingServiceWorkerUrl(), {
        updateViaCache: 'none',
      });
      // Ensure the worker is active before requesting the FCM token.
      const registration = await navigator.serviceWorker.ready;

      const token = await getToken(msg, {
        vapidKey: VAPID_PUBLIC_KEY,
        serviceWorkerRegistration: registration,
      });

      if (!token) {
        toast('Не вдалося отримати токен');
        return false;
      }

      // Only report success once the backend has stored the token, otherwise
      // the toggle would show "enabled" while scheduled reminders skip the user.
      if (auth.currentUser) {
        await apiClient.notifications.subscribe(
          token,
          navigator.userAgent,
          this.getReminderTime(),
          getLocalTimeZone()
        );
      }

      localStorage.setItem(VAPID_KEY_STORAGE, token);
      localStorage.setItem(NOTIFY_ENABLED_KEY, '1');

      toast('Сповіщення увімкнено!');
      return true;
    } catch (e) {
      console.error('FCM: Subscribe error', e);
      localStorage.removeItem(VAPID_KEY_STORAGE);
      localStorage.setItem(NOTIFY_ENABLED_KEY, '0');
      toast('Помилка при підключенні сповіщень');
      return false;
    }
  },

  async unsubscribe(): Promise<void> {
    localStorage.removeItem(VAPID_KEY_STORAGE);
    localStorage.setItem(NOTIFY_ENABLED_KEY, '0');

    try {
      const msg = getMessagingInstance();
      if (msg) await deleteToken(msg);
    } catch (e) {
      console.error('FCM: deleteToken error', e);
    }

    if (auth.currentUser) {
      try {
        await apiClient.notifications.unsubscribe();
      } catch (e) {
        console.error('FCM: Unsubscribe error', e);
      }
    }

    toast('Сповіщення вимкнено');
  },

  async toggle(): Promise<boolean> {
    if (this.isEnabled()) {
      await this.unsubscribe();
      return false;
    } else {
      return await this.subscribe();
    }
  }
};

export default Notifications;
