import crypto from 'node:crypto';
import cors from 'cors';
import helmet from 'helmet';
import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { AppError } from './errorHandler';

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Recursively strips prototype-pollution keys from parsed JSON payloads.
 */
function stripDangerousKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stripDangerousKeys);
  }
  if (value !== null && typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (!DANGEROUS_KEYS.has(key)) {
        clean[key] = stripDangerousKeys(val);
      }
    }
    return clean;
  }
  return value;
}

/**
 * Helmet security headers tuned for a JSON API.
 */
export const securityHeaders = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'none'"],
      frameAncestors: ["'none'"],
    },
  },
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  hsts: {
    maxAge: 31_536_000,
    includeSubDomains: true,
  },
});

/**
 * Strict CORS policy validating against the configured origin allowlist.
 * Requests with no Origin header (e.g., server-to-server, curl, mobile native)
 * are allowed while browser cross-origin requests are strictly checked.
 */
export const corsMiddleware = cors({
  origin(origin, callback) {
    if (!origin) {
      callback(null, true);
      return;
    }
    if (env.allowedOrigins.includes(origin) || (!env.isProduction && /^https?:\/\/localhost(:\d+)?$/.test(origin))) {
      callback(null, true);
      return;
    }
    callback(new AppError(403, 'CORS_FORBIDDEN', 'Origin not allowed by CORS policy'));
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
  exposedHeaders: ['X-Request-Id', 'X-RateLimit-Limit', 'X-RateLimit-Remaining', 'X-RateLimit-Reset'],
  credentials: true,
  maxAge: 86_400,
});

/**
 * Attaches a correlation X-Request-Id header to every request and response.
 */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header('X-Request-Id');
  const requestId =
    incoming && /^[a-zA-Z0-9_-]{8,64}$/.test(incoming)
      ? incoming
      : crypto.randomUUID();

  req.headers['x-request-id'] = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}

/**
 * Sanitizes request body against prototype pollution keys.
 */
export function sanitizePayload(req: Request, _res: Response, next: NextFunction): void {
  if (req.body && typeof req.body === 'object') {
    req.body = stripDangerousKeys(req.body);
  }
  next();
}
