import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { createApp } from './app';
import { sendDailyReminders } from './modules/notifications/notifications.service';

const app = createApp();

/**
 * HTTPS Cloud Function serving the modular REST API (`/api/v1/...`).
 * CORS is handled explicitly by Express middleware.
 */
export const api = onRequest(
  {
    cors: false,
    memory: '256MiB',
    timeoutSeconds: 60,
    maxInstances: 20,
  },
  app
);

/**
 * Runs every 15 minutes and sends each user's daily reminder at their chosen
 * local time (stored as reminderTime + IANA timeZone per subscription).
 */
export const dailyReminder = onSchedule(
  { schedule: '*/15 * * * *', timeZone: 'UTC' },
  async () => {
    const result = await sendDailyReminders();
    if (result.due > 0 || result.sent > 0 || result.pruned > 0) {
      console.log('dailyReminder completed:', result);
    }
  }
);
