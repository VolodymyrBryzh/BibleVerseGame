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

if (hasConfig) {
  importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js');
  importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js');

  firebase.initializeApp(firebaseConfig);
  const messaging = firebase.messaging();

  messaging.onBackgroundMessage((payload) => {
    const { title, body, icon } = payload.notification || {};
    self.registration.showNotification(title || 'Слово Живе', {
      body: body || 'Час вивчити вірш дня!',
      icon: icon || '/icon-192.png',
      badge: '/icon-192.png',
      data: { url: '/' },
    });
  });
} else {
  console.warn('FCM: Firebase config is missing in service worker URL; background messaging disabled');
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          return client.focus();
        }
      }
      return clients.openWindow(url);
    })
  );
});

// Add a fetch event listener to satisfy PWA installability requirements
self.addEventListener('fetch', (event) => {
  // This can be expanded later for custom offline caching if needed
});
