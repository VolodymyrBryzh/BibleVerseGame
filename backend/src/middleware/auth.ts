import { NextFunction, Request, Response } from 'express';
import { auth } from '../config/firebase';
import { AppError } from './errorHandler';

export interface AuthenticatedUser {
  uid: string;
  email?: string;
  isAnonymous: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

/**
 * Verifies the Firebase ID token from the Authorization Bearer header.
 * Attaches `req.user` on success or fails with 401 UNAUTHORIZED.
 */
export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next(new AppError(401, 'UNAUTHORIZED', 'Missing or malformed Authorization header'));
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token || token.length > 4096) {
    next(new AppError(401, 'UNAUTHORIZED', 'Invalid authentication token'));
    return;
  }

  try {
    const decoded = await auth.verifyIdToken(token, true);
    req.user = {
      uid: decoded.uid,
      email: decoded.email,
      isAnonymous: decoded.firebase?.sign_in_provider === 'anonymous',
    };
    next();
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'auth/id-token-revoked') {
      next(new AppError(401, 'TOKEN_REVOKED', 'Session has been revoked; please sign in again'));
      return;
    }
    if (code === 'auth/id-token-expired') {
      next(new AppError(401, 'TOKEN_EXPIRED', 'Authentication token expired'));
      return;
    }
    next(new AppError(401, 'UNAUTHORIZED', 'Invalid or expired authentication token'));
  }
}

/**
 * Helper to safely extract authenticated UID from a guarded request.
 */
export function getAuthUid(req: Request): string {
  if (!req.user?.uid) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user context missing');
  }
  return req.user.uid;
}
