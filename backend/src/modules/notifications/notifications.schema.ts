import { z } from 'zod';
import { isValidTimeZone } from './notifications.time';

const reminderTimeSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):(00|15|30|45)$/, 'reminderTime must be HH:MM in 15-minute increments');

const timeZoneSchema = z
  .string()
  .trim()
  .min(1, 'Invalid time zone')
  .max(64, 'Invalid time zone')
  .refine(isValidTimeZone, 'Invalid IANA time zone');

export const subscribeNotificationsSchema = z.object({
  token: z.string().trim().min(20, 'Invalid FCM token').max(512),
  platform: z.string().trim().max(256).optional(),
  reminderTime: reminderTimeSchema.optional(),
  timeZone: timeZoneSchema.optional(),
});

export type SubscribeNotificationsInput = z.infer<typeof subscribeNotificationsSchema>;
