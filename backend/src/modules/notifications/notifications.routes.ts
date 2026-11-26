import { Router } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { writeRateLimiter } from '../../middleware/rateLimit';
import { validateBody } from '../../middleware/validate';
import * as notificationsController from './notifications.controller';
import { subscribeNotificationsSchema } from './notifications.schema';

export const notificationsRouter = Router();

notificationsRouter.get('/status', asyncHandler(notificationsController.status));
notificationsRouter.post(
  '/subscribe',
  writeRateLimiter,
  validateBody(subscribeNotificationsSchema),
  asyncHandler(notificationsController.subscribe)
);
notificationsRouter.delete('/subscribe', writeRateLimiter, asyncHandler(notificationsController.unsubscribe));
