import admin from 'firebase-admin';

/**
 * Singleton Firebase Admin SDK initialization.
 */
if (admin.apps.length === 0) {
  admin.initializeApp();
}

export const db = admin.firestore();
db.settings({ ignoreUndefinedProperties: true });

export const auth = admin.auth();
export const messaging = admin.messaging();
export { admin };
