import { z } from 'zod';
import { ALLOWED_GAME_MODES, GAME_RULES } from '../../config/game';

export const recordAttemptSchema = z.object({
  verseId: z.string().trim().min(1).max(128),
  mode: z.enum(ALLOWED_GAME_MODES),
  translationKey: z.string().trim().min(1).max(20),
  success: z.boolean().optional(),
  accuracy: z.number().min(0).max(1),
  duration: z.number().int().min(0).max(3600).default(0),
  tzOffsetMinutes: z.number().int().min(-720).max(840).optional(),
  idempotencyKey: z
    .string()
    .trim()
    .min(8)
    .max(128)
    .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid idempotencyKey format')
    .optional(),
});

export const listAttemptsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(GAME_RULES.MAX_ATTEMPTS_PAGE_LIMIT).default(200),
  cursor: z.string().trim().min(1).max(128).optional(),
});

export type RecordAttemptInput = z.infer<typeof recordAttemptSchema>;
export type ListAttemptsQuery = z.infer<typeof listAttemptsQuerySchema>;
