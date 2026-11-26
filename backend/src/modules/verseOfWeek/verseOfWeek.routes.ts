import { Router } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { writeRateLimiter } from '../../middleware/rateLimit';
import { validateBody } from '../../middleware/validate';
import * as verseOfWeekController from './verseOfWeek.controller';
import { setVerseOfWeekSchema } from './verseOfWeek.schema';

export const verseOfWeekRouter = Router();

verseOfWeekRouter.get('/', asyncHandler(verseOfWeekController.get));
verseOfWeekRouter.put('/', writeRateLimiter, validateBody(setVerseOfWeekSchema), asyncHandler(verseOfWeekController.setManual));
