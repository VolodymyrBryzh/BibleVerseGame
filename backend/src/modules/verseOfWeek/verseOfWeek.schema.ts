import { z } from 'zod';

export const setVerseOfWeekSchema = z.object({
  verseId: z
    .string()
    .trim()
    .min(1, 'verseId is required')
    .max(128)
    .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid verseId format'),
});

export type SetVerseOfWeekInput = z.infer<typeof setVerseOfWeekSchema>;
