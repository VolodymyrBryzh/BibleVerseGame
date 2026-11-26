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
 * Scheduled Cloud Function for daily verse reminders at 09:00 UTC.
 */
export const dailyReminder = onSchedule('every day 09:00', async () => {
  const result = await sendDailyReminders();
  console.log('dailyReminder completed:', result);
});
