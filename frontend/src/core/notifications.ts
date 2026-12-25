import { getMessaging, getToken, deleteToken, onMessage } from 'firebase/messaging';
import { getApp } from 'firebase/app';
import { auth, getMessagingServiceWorkerUrl, onAuth } from './firebase';
import { apiClient } from './api';
import { toast } from '../utils/helpers';
import { GAME_CONFIG } from '../constants/config';

const VAPID_KEY_STORAGE = GAME_CONFIG.STORAGE_KEYS.FCM_TOKEN;
const NOTIFY_ENABLED_KEY = GAME_CONFIG.STORAGE_KEYS.NOTIFY_ENABLED;
const VAPID_PUBLIC_KEY = import.meta.env.VITE_FIREBASE_VAPID_KEY;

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

const Notifications = {
  async init(): Promise<void> {
    const msg = getMessagingInstance();
    if (!msg) return;

    onMessage(msg, (payload) => {
      const title = payload.notification?.title || payload.data?.title || 'Слово Живе';
      const body = payload.notification?.body || payload.data?.body || '';
      toast(`${title}: ${body}`);
    });

    // Re-sync the stored FCM token with the backend after login/startup
    // (e.g. if a previous subscribe request failed due to a network/CORS error).
    onAuth((user) => {
      if (!user) return;
      const token = localStorage.getItem(VAPID_KEY_STORAGE);
      if (!this.isEnabled() || !token) return;
      apiClient.notifications.subscribe(token, navigator.userAgent).catch((e) => {
        console.error('FCM: Failed to sync subscription', e);
      });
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
        await apiClient.notifications.subscribe(token, navigator.userAgent);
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
