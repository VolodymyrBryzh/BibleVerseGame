import { NextFunction, Request, Response } from 'express';
import { ZodError, ZodTypeAny } from 'zod';
import { AppError } from './errorHandler';

function formatZodError(err: ZodError): { path: string; message: string }[] {
  return err.issues.map((issue) => ({
    path: issue.path.join('.') || 'root',
    message: issue.message,
  }));
}

/**
 * Validates and replaces `req.body` using the provided Zod schema.
 */
export function validateBody<T extends ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      next(new AppError(400, 'VALIDATION_ERROR', 'Invalid request body', formatZodError(result.error)));
      return;
    }
    req.body = result.data;
    next();
  };
}

/**
 * Validates and replaces `req.query` using the provided Zod schema.
 */
export function validateQuery<T extends ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      next(new AppError(400, 'VALIDATION_ERROR', 'Invalid query parameters', formatZodError(result.error)));
      return;
    }
    req.query = result.data;
    next();
  };
}

/**
 * Validates `req.params` using the provided Zod schema.
 */
export function validateParams<T extends ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      next(new AppError(400, 'VALIDATION_ERROR', 'Invalid route parameters', formatZodError(result.error)));
      return;
    }
    req.params = result.data;
    next();
  };
}
