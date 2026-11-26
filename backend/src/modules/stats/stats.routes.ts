import { Router } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { writeRateLimiter } from '../../middleware/rateLimit';
import { validateBody, validateQuery } from '../../middleware/validate';
import * as statsController from './stats.controller';
import { listAttemptsQuerySchema, recordAttemptSchema } from './stats.schema';

export const statsRouter = Router();

statsRouter.get('/', asyncHandler(statsController.summary));
statsRouter.get('/attempts', validateQuery(listAttemptsQuerySchema), asyncHandler(statsController.listAttempts));
statsRouter.post('/attempts', writeRateLimiter, validateBody(recordAttemptSchema), asyncHandler(statsController.record));
statsRouter.post('/hints/deduct', writeRateLimiter, asyncHandler(statsController.deductHint));
