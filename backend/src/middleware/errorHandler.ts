import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';

/**
 * Structured operational error with HTTP status and machine-readable code.
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

/**
 * Wraps async Express route handlers and forwards rejections to errorHandler.
 */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * 404 handler for unmatched API routes.
 */
export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(404, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`));
}

/**
 * Centralized error handler that masks internal errors in production.
 */
export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const requestId = req.header('X-Request-Id') || undefined;

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
        ...(requestId ? { requestId } : {}),
      },
    });
    return;
  }

  // Handle payload too large from express.json()
  if (
    typeof err === 'object' &&
    err !== null &&
    ((err as { type?: string }).type === 'entity.too.large' ||
      (err as { status?: number }).status === 413)
  ) {
    res.status(413).json({
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request body exceeds maximum allowed size (1MB)',
        ...(requestId ? { requestId } : {}),
      },
    });
    return;
  }

  // Handle malformed JSON body from express.json()
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body',
        ...(requestId ? { requestId } : {}),
      },
    });
    return;
  }

  console.error('[API Error]', {
    requestId,
    method: req.method,
    path: req.originalUrl,
    error: err instanceof Error ? err.message : String(err),
  });

  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: env.isProduction
        ? 'An unexpected internal error occurred'
        : err instanceof Error
          ? err.message
          : 'Internal server error',
      ...(requestId ? { requestId } : {}),
    },
  });
}
