// ============================================================================
// QUIZ ME! 2.0 — TYPED ERROR TAXONOMY & EXPRESS ERROR HANDLER
// ============================================================================

import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { sanitizeErrorMessage } from '../securityMiddleware';
import { logger } from './logger';
import { errorReporter } from '../infra/logger';

export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'AUTHENTICATION_ERROR'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'AI_SERVICE_ERROR'
  | 'DATABASE_UNAVAILABLE'
  | 'INTERNAL_ERROR';

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    code: ErrorCode = 'INTERNAL_ERROR',
    statusCode = 500,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 'VALIDATION_ERROR', 400, details);
  }
}

export class AuthenticationError extends AppError {
  constructor(message = 'Authentication is required for this action.') {
    super(message, 'AUTHENTICATION_ERROR', 401);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to perform this action.') {
    super(message, 'FORBIDDEN', 403);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Requested resource was not found.') {
    super(message, 'NOT_FOUND', 404);
  }
}

export class RateLimitError extends AppError {
  constructor(message = 'Too many requests. Please wait and retry.') {
    super(message, 'RATE_LIMITED', 429);
  }
}

export class AIServiceError extends AppError {
  constructor(message = 'AI service is temporarily unavailable.', statusCode = 503) {
    super(message, 'AI_SERVICE_ERROR', statusCode);
  }
}

export class DatabaseUnavailableError extends AppError {
  constructor(message = 'Relational database is not configured or temporarily unavailable.') {
    super(message, 'DATABASE_UNAVAILABLE', 503);
  }
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function errorHandlerMiddleware(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const requestId = (req as Request & { requestId?: string }).requestId || 'unknown';
  const appErr = err instanceof AppError ? err : null;
  const statusCode = appErr ? appErr.statusCode : 500;
  const code: ErrorCode = appErr ? appErr.code : 'INTERNAL_ERROR';
  const safeError = sanitizeErrorMessage(err, 'An unexpected server error occurred.');

  errorReporter.capture(code, safeError, {
    requestId,
    method: req.method,
    path: req.originalUrl || req.url,
  });

  logger.error('API', safeError, {
    requestId,
    method: req.method,
    path: req.originalUrl || req.url,
    statusCode,
    code,
  });

  if (res.headersSent) {
    return;
  }

  res.status(statusCode).json({
    success: false,
    code,
    error: safeError,
    requestId,
  });
}
