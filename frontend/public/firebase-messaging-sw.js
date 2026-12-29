// Firebase config is passed via query string when the service worker is registered
// (see frontend/src/core/firebase.ts → getMessagingServiceWorkerUrl).
// This keeps keys out of source; values come from VITE_FIREBASE_* env vars at build time.
const params = new URL(self.location.href).searchParams;
const firebaseConfig = {
  apiKey: params.get('apiKey'),
  authDomain: params.get('authDomain'),
  projectId: params.get('projectId'),
  storageBucket: params.get('storageBucket'),
  messagingSenderId: params.get('messagingSenderId'),
  appId: params.get('appId'),
};

const hasConfig = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
);

// Activate updated worker immediately instead of waiting for all tabs to close.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

if (hasConfig) {
  importScripts('https://www.gstatic.com/firebasejs/12.12.1/firebase-app-compat.js');
  importScripts('https://www.gstatic.com/firebasejs/12.12.1/firebase-messaging-compat.js');

  firebase.initializeApp(firebaseConfig);
  const messaging = firebase.messaging();

  messaging.onBackgroundMessage((payload) => {
    // Messages with a `notification` payload are displayed automatically by FCM.
    // Showing another notification here would produce duplicates on Chrome.
    if (payload.notification) return;

    const title = payload.data?.title || 'Слово Живе';
    const body = payload.data?.body || 'Час вивчити вірш дня!';
    const url = payload.data?.url || '/';
    const tag = payload.data?.tag || 'daily-reminder';
    self.registration.showNotification(title, {
      body,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      // Replace an existing notification with the same tag so a duplicate
      // delivery of the same reminder does not stack in the notification tray.
      tag,
      renotify: false,
      data: { url },
    });
  });
} else {
  console.warn('FCM: Firebase config is missing in service worker URL; background messaging disabled');
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});

// Add a fetch event listener to satisfy PWA installability requirements
self.addEventListener('fetch', (event) => {
  // This can be expanded later for custom offline caching if needed
});
