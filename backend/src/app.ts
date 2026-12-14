import express from 'express';
import compression from 'compression';
import { requireAuth } from './middleware/auth';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { preAuthIpRateLimiter, standardRateLimiter } from './middleware/rateLimit';
import {
  corsMiddleware,
  requestIdMiddleware,
  sanitizePayload,
  securityHeaders,
} from './middleware/security';
import { healthRouter } from './modules/health/health.routes';
import { versesRouter } from './modules/verses/verses.routes';
import { statsRouter } from './modules/stats/stats.routes';
import { verseOfWeekRouter } from './modules/verseOfWeek/verseOfWeek.routes';
import { notificationsRouter } from './modules/notifications/notifications.routes';
import { syncRouter } from './modules/sync/sync.routes';

/**
 * Builds and configures the Express application with security, compression,
 * rate limiting, authentication, and modular domain routers.
 */
export function createApp(): express.Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Core security & request correlation middleware
  app.use(requestIdMiddleware);
  app.use(securityHeaders);
  app.use(corsMiddleware);
  app.use(compression());
  app.use(express.json({ limit: '1mb' }));
  app.use(sanitizePayload);

  // Public health check (rate-limited by IP)
  app.use('/api/v1/health', standardRateLimiter, healthRouter);

  // Protected API routes: IP rate limit BEFORE Firebase token verification, then per-UID rate limit
  const apiV1 = express.Router();
  apiV1.use(preAuthIpRateLimiter);
  apiV1.use(requireAuth);
  apiV1.use(standardRateLimiter);

  apiV1.use('/verses', versesRouter);
  apiV1.use('/stats', statsRouter);
  apiV1.use('/verse-of-week', verseOfWeekRouter);
  apiV1.use('/notifications', notificationsRouter);
  apiV1.use('/sync', syncRouter);

  app.use('/api/v1', apiV1);

  // Fallback 404 and centralized error handler
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
