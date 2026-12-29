import { db, messaging } from '../../config/firebase';
import { SubscribeNotificationsInput } from './notifications.schema';
import {
  DEFAULT_REMINDER_TIME,
  DEFAULT_TIME_ZONE,
  isReminderDue,
} from './notifications.time';

export interface NotificationSettings {
  enabled: boolean;
  updatedAt?: number;
  reminderTime?: string;
  timeZone?: string;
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
    reminderTime:
      typeof data?.reminderTime === 'string' ? data.reminderTime : DEFAULT_REMINDER_TIME,
    timeZone: typeof data?.timeZone === 'string' ? data.timeZone : DEFAULT_TIME_ZONE,
  };
}

export async function subscribe(
  uid: string,
  input: SubscribeNotificationsInput
): Promise<NotificationSettings> {
  const updatedAt = Date.now();
  const snap = await fcmDoc(uid).get();
  const existing = snap.exists ? snap.data() : undefined;
  const reminderTime =
    input.reminderTime ||
    (typeof existing?.reminderTime === 'string' ? existing.reminderTime : DEFAULT_REMINDER_TIME);
  const timeZone =
    input.timeZone ||
    (typeof existing?.timeZone === 'string' ? existing.timeZone : DEFAULT_TIME_ZONE);

  await fcmDoc(uid).set(
    {
      token: input.token,
      enabled: true,
      updatedAt,
      platform: input.platform || 'web',
      reminderTime,
      timeZone,
    },
    { merge: true }
  );
  return { enabled: true, updatedAt, reminderTime, timeZone };
}

export async function unsubscribe(uid: string): Promise<NotificationSettings> {
  await fcmDoc(uid).delete();
  return { enabled: false };
}

interface DueSubscription {
  ref: FirebaseFirestore.DocumentReference;
  localDate: string;
}

/**
 * Scheduled job (runs every 15 minutes): sends daily reminders to users whose
 * local time matches their chosen reminderTime, and prunes invalid FCM tokens.
 */
export async function sendDailyReminders(
  now: Date = new Date()
): Promise<{ due: number; sent: number; pruned: number; failed: number }> {
  const snapshot = await db
    .collectionGroup('metadata')
    .where('enabled', '==', true)
    .get();

  const tokenEntries = new Map<string, DueSubscription[]>();

  snapshot.forEach((doc) => {
    if (doc.id !== 'fcm') return;
    const data = doc.data();
    const token = data?.token;
    if (typeof token !== 'string' || token.length === 0) return;

    const reminderTime =
      typeof data?.reminderTime === 'string' ? data.reminderTime : DEFAULT_REMINDER_TIME;
    const timeZone =
      typeof data?.timeZone === 'string' ? data.timeZone : DEFAULT_TIME_ZONE;
    const due = isReminderDue(reminderTime, timeZone, now);

    if (!due.due || !due.localDate) return;
    if (data?.lastSentDate === due.localDate) return;

    const entries = tokenEntries.get(token) || [];
    entries.push({ ref: doc.ref, localDate: due.localDate });
    tokenEntries.set(token, entries);
  });

  const tokens = Array.from(tokenEntries.keys());
  if (tokens.length === 0) {
    return { due: 0, sent: 0, pruned: 0, failed: 0 };
  }

  const title = 'Слово Живе';
  const body = 'Час вивчити вірш дня! 📖';
  // A stable tag makes the browser replace an existing reminder instead of
  // stacking a second one if FCM/Chrome delivers the same push twice (FCM is
  // at-least-once and can redeliver a message the device did not acknowledge).
  const tag = 'daily-reminder';
  const message = {
    notification: {
      title,
      body,
    },
    data: { url: '/', tag },
    webpush: {
      notification: {
        title,
        body,
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        tag,
        renotify: false,
      },
      fcmOptions: { link: '/' },
    },
  };

  let sent = 0;
  let failed = 0;
  const invalidRefs = new Map<string, FirebaseFirestore.DocumentReference>();
  const lastSentUpdates: DueSubscription[] = [];
  const batchSize = 500;

  for (let i = 0; i < tokens.length; i += batchSize) {
    const batchTokens = tokens.slice(i, i + batchSize);
    const response = await messaging.sendEachForMulticast({
      ...message,
      tokens: batchTokens,
    });

    response.responses.forEach((resp, idx) => {
      const token = batchTokens[idx];
      const entries = tokenEntries.get(token) || [];
      if (resp.success) {
        sent += 1;
        lastSentUpdates.push(...entries);
        return;
      }
      failed += 1;
      const code = resp.error?.code;
      if (
        code === 'messaging/invalid-registration-token' ||
        code === 'messaging/registration-token-not-registered'
      ) {
        for (const entry of entries) {
          invalidRefs.set(entry.ref.path, entry.ref);
        }
      }
    });
  }

  // Record the local date sent so the same user is not notified again today.
  for (let i = 0; i < lastSentUpdates.length; i += batchSize) {
    const batch = db.batch();
    for (const entry of lastSentUpdates.slice(i, i + batchSize)) {
      batch.update(entry.ref, { lastSentDate: entry.localDate });
    }
    await batch.commit();
  }

  const staleRefs = Array.from(invalidRefs.values());
  for (let i = 0; i < staleRefs.length; i += batchSize) {
    const batch = db.batch();
    for (const ref of staleRefs.slice(i, i + batchSize)) {
      batch.delete(ref);
    }
    await batch.commit();
  }

  return { due: tokens.length, sent, pruned: staleRefs.length, failed };
}
