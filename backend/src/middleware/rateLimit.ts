import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { AppError } from './errorHandler';

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

export interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
  ipOnly?: boolean;
}

/**
 * Creates a memory-bounded sliding-window rate limiter keyed by authenticated UID or client IP.
 */
export function createRateLimiter(options: RateLimitOptions) {
  const buckets = new Map<string, RateLimitBucket>();
  let lastPrune = Date.now();

  const pruneExpired = (now: number): void => {
    if (now - lastPrune < options.windowMs) return;
    lastPrune = now;
    for (const [key, bucket] of buckets.entries()) {
      if (bucket.resetAt <= now) {
        buckets.delete(key);
      }
    }
  };

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    pruneExpired(now);

    const ipIdentity = req.ip || req.socket.remoteAddress || 'unknown';
    const identity = options.ipOnly ? ipIdentity : req.user?.uid || ipIdentity;
    const key = `${options.keyPrefix}:${identity}`;

    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + options.windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;

    const remaining = Math.max(0, options.maxRequests - bucket.count);
    const resetSeconds = Math.ceil((bucket.resetAt - now) / 1000);

    res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)));

    if (bucket.count > options.maxRequests) {
      res.setHeader('Retry-After', String(Math.max(1, resetSeconds)));
      next(
        new AppError(
          429,
          'RATE_LIMIT_EXCEEDED',
          'Too many requests. Please slow down and try again shortly.'
        )
      );
      return;
    }

    next();
  };
}

export const preAuthIpRateLimiter = createRateLimiter({
  windowMs: env.rateLimitWindowMs,
  maxRequests: env.rateLimitMaxStandard * 2,
  keyPrefix: 'preauth-ip',
  ipOnly: true,
});

export const standardRateLimiter = createRateLimiter({
  windowMs: env.rateLimitWindowMs,
  maxRequests: env.rateLimitMaxStandard,
  keyPrefix: 'std',
});

export const writeRateLimiter = createRateLimiter({
  windowMs: env.rateLimitWindowMs,
  maxRequests: env.rateLimitMaxWrite,
  keyPrefix: 'write',
});

export const importRateLimiter = createRateLimiter({
  windowMs: 5 * 60_000,
  maxRequests: env.rateLimitMaxImport,
  keyPrefix: 'import',
});
