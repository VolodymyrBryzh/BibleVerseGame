import { Router } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { importRateLimiter, writeRateLimiter } from '../../middleware/rateLimit';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate';
import * as versesController from './verses.controller';
import {
  bulkImportSchema,
  listVersesQuerySchema,
  verseIdParamsSchema,
  verseInputSchema,
  verseUpdateSchema,
} from './verses.schema';

export const versesRouter = Router();

versesRouter.get('/', validateQuery(listVersesQuerySchema), asyncHandler(versesController.list));
versesRouter.get('/:id', validateParams(verseIdParamsSchema), asyncHandler(versesController.getOne));
versesRouter.post('/', writeRateLimiter, validateBody(verseInputSchema), asyncHandler(versesController.create));
versesRouter.post('/import', importRateLimiter, validateBody(bulkImportSchema), asyncHandler(versesController.bulkImport));
versesRouter.put('/:id', writeRateLimiter, validateParams(verseIdParamsSchema), validateBody(verseUpdateSchema), asyncHandler(versesController.update));
versesRouter.delete('/:id', writeRateLimiter, validateParams(verseIdParamsSchema), asyncHandler(versesController.remove));
