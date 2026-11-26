import { z } from 'zod';
import { GAME_RULES } from '../../config/game';

const translationKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(20);

const translationTextSchema = z
  .string()
  .trim()
  .min(1, 'Verse translation text cannot be empty')
  .max(5000, 'Verse translation text exceeds maximum length');

export const verseInputSchema = z
  .object({
    book: z.string().trim().min(1, 'Book is required').max(100),
    chapter: z.number().int().min(1).max(200),
    verse: z.number().int().min(1).max(200),
    verseTo: z.number().int().min(1).max(200).optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
    translations: z
      .record(translationKeySchema, translationTextSchema)
      .refine((obj) => Object.keys(obj).length >= 1, {
        message: 'At least one translation is required',
      }),
  })
  .refine(
    (data) => data.verseTo === undefined || data.verseTo >= data.verse,
    { message: 'verseTo must be greater than or equal to verse', path: ['verseTo'] }
  );

export const verseUpdateSchema = z
  .object({
    book: z.string().trim().min(1).max(100).optional(),
    chapter: z.number().int().min(1).max(200).optional(),
    verse: z.number().int().min(1).max(200).optional(),
    verseTo: z.number().int().min(1).max(200).nullable().optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
    translations: z
      .record(translationKeySchema, translationTextSchema)
      .refine((obj) => Object.keys(obj).length >= 1, {
        message: 'At least one translation is required',
      })
      .optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const bulkImportSchema = z.object({
  verses: z
    .array(verseInputSchema)
    .min(1, 'At least one verse is required')
    .max(GAME_RULES.MAX_BATCH_IMPORT, `Maximum ${GAME_RULES.MAX_BATCH_IMPORT} verses per import`),
});

export const verseIdParamsSchema = z.object({
  id: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/, 'Invalid verse ID format'),
});

export const listVersesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(GAME_RULES.MAX_VERSES_PAGE_LIMIT).default(200),
  cursor: z.string().trim().min(1).max(128).optional(),
  search: z.string().trim().max(100).optional(),
});

export type VerseInput = z.infer<typeof verseInputSchema>;
export type VerseUpdate = z.infer<typeof verseUpdateSchema>;
export type ListVersesQuery = z.infer<typeof listVersesQuerySchema>;
