import { db, messaging } from '../../config/firebase';
import { SubscribeNotificationsInput } from './notifications.schema';

export interface NotificationSettings {
  enabled: boolean;
  updatedAt?: number;
}

const fcmDoc = (uid: string) => db.doc(`users/${uid}/metadata/fcm`);

export async function getStatus(uid: string): Promise<NotificationSettings> {
  const snap = await fcmDoc(uid).get();
  if (!snap.exists) {
    return { enabled: false };
  }
  const data = snap.data();
  return {
    enabled: Boolean(data?.enabled && data?.token),
    updatedAt: data?.updatedAt,
  };
}

export async function subscribe(
  uid: string,
  input: SubscribeNotificationsInput
): Promise<NotificationSettings> {
  const updatedAt = Date.now();
  await fcmDoc(uid).set({
    token: input.token,
    enabled: true,
    updatedAt,
    platform: input.platform || 'web',
  });
  return { enabled: true, updatedAt };
}

export async function unsubscribe(uid: string): Promise<NotificationSettings> {
  await fcmDoc(uid).delete();
  return { enabled: false };
}

/**
 * Scheduled job: sends daily reminder notifications to all subscribed users
 * and prunes invalid/unregistered FCM tokens in batches.
 */
export async function sendDailyReminders(): Promise<{ sent: number; pruned: number }> {
  const snapshot = await db
    .collectionGroup('metadata')
    .where('enabled', '==', true)
    .get();

  const tokenRefs = new Map<string, FirebaseFirestore.DocumentReference>();
  snapshot.forEach((doc) => {
    const token = doc.data()?.token;
    if (doc.id === 'fcm' && typeof token === 'string' && token.length > 0) {
      tokenRefs.set(token, doc.ref);
    }
  });

  const tokens = Array.from(tokenRefs.keys());
  if (tokens.length === 0) {
    return { sent: 0, pruned: 0 };
  }

  const message = {
    notification: {
      title: 'Слово Живе',
      body: 'Час вивчити вірш дня! 📖',
    },
    data: { url: '/' },
    webpush: {
      fcmOptions: { link: '/' },
    },
  };

  let sent = 0;
  const invalidRefs: FirebaseFirestore.DocumentReference[] = [];
  const batchSize = 500;

  for (let i = 0; i < tokens.length; i += batchSize) {
    const batchTokens = tokens.slice(i, i + batchSize);
    const response = await messaging.sendEachForMulticast({
      ...message,
      tokens: batchTokens,
    });

    response.responses.forEach((resp, idx) => {
      if (resp.success) {
        sent += 1;
        return;
      }
      const code = resp.error?.code;
      if (
        code === 'messaging/invalid-registration-token' ||
        code === 'messaging/registration-token-not-registered'
      ) {
        const ref = tokenRefs.get(batchTokens[idx]);
        if (ref) invalidRefs.push(ref);
      }
    });
  }

  // Delete stale tokens in batches of 500 instead of N+1 collectionGroup queries
  for (let i = 0; i < invalidRefs.length; i += batchSize) {
    const batch = db.batch();
    const chunk = invalidRefs.slice(i, i + batchSize);
    for (const ref of chunk) {
      batch.delete(ref);
    }
    await batch.commit();
  }

  return { sent, pruned: invalidRefs.length };
}
