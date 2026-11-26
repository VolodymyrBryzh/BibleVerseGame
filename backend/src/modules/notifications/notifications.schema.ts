import { z } from 'zod';

export const subscribeNotificationsSchema = z.object({
  token: z.string().trim().min(20, 'Invalid FCM token').max(512),
  platform: z.string().trim().max(256).optional(),
});

export type SubscribeNotificationsInput = z.infer<typeof subscribeNotificationsSchema>;
