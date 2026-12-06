import { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { DecodedIdToken } from 'firebase-admin/auth';
import {
  guestPreviewBurstRateLimiter,
  guestPreviewDailyRateLimiter,
} from '../../server/securityMiddleware.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  isGuestPreview?: boolean;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing token' });
  }

  const token = authHeader.split('Bearer ')[1];
  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    req.user = decodedToken;
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};

/**
 * Allows either a verified Firebase ID token OR explicit Guest Preview mode
 * (via `X-QuizMe-Preview: guest`) strictly constrained by IP burst and daily quotas.
 * Intended strictly for stateless educational AI endpoints (never user-data DB routes).
 */
export const requireAuthOrGuestPreview = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split('Bearer ')[1];
    try {
      const decodedToken = await adminAuth.verifyIdToken(token);
      req.user = decodedToken;
      req.isGuestPreview = false;
      return next();
    } catch (error) {
      console.error('Error verifying Firebase ID token:', error);
      return res.status(401).json({ error: 'Unauthorized: Invalid token' });
    }
  }

  const previewHeader = String(req.headers['x-quizme-preview'] || '').trim().toLowerCase();
  if (previewHeader === 'guest') {
    req.isGuestPreview = true;
    return guestPreviewDailyRateLimiter(req, res, () => {
      guestPreviewBurstRateLimiter(req, res, next);
    });
  }

  return res.status(401).json({ error: 'Unauthorized: Missing token' });
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split('Bearer ')[1];
    try {
      const decodedToken = await adminAuth.verifyIdToken(token);
      req.user = decodedToken;
    } catch {
      // Token expired or invalid, proceed unauthenticated
    }
  }
  next();
};
