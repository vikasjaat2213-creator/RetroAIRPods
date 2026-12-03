import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { ZodError, type ZodTypeAny } from 'zod';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError, BadRequestError, ForbiddenError } from '../utils/errors.js';

const vercelOrigins = [
  process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
  process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : '',
].filter(Boolean);

export const allowedOrigins = new Set(
  env.CORS_ORIGIN.split(',')
    .map((o) => o.trim())
    .filter(Boolean)
    .concat([env.APP_URL, 'http://localhost:5173', 'http://127.0.0.1:5173', ...vercelOrigins])
);

export function csrfOriginProtection(req: Request, _res: Response, next: NextFunction) {
  const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);
  if (safeMethods.has(req.method)) return next();

  // Webhooks are authenticated via cryptographic HMAC signatures, not browser origins
  if (req.path.startsWith('/api/payments/webhook')) return next();

  const origin = req.headers.origin;
  if (origin && !allowedOrigins.has(origin)) {
    return next(new ForbiddenError('Origin blocked by CSRF policy.', 'CSRF_ORIGIN_MISMATCH'));
  }

  const referer = req.headers.referer;
  if (!origin && referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (!allowedOrigins.has(refOrigin)) {
        return next(new ForbiddenError('Referer blocked by CSRF policy.', 'CSRF_REFERER_MISMATCH'));
      }
    } catch {
      return next(new ForbiddenError('Invalid referer header.', 'CSRF_INVALID_REFERER'));
    }
  }

  next();
}

export const generalApiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test',
  message: { success: false, code: 'RATE_LIMITED', message: 'Too many requests. Please slow down.' },
});

export const customerAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test',
  message: {
    success: false,
    code: 'AUTH_RATE_LIMITED',
    message: 'Too many authentication attempts. Please try again in 15 minutes.',
  },
});

export const adminLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'ADMIN_LOGIN_RATE_LIMITED',
    message: 'Too many admin login attempts from this IP. Please wait 15 minutes.',
  },
});

export const otpRequestLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 6,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test',
  message: {
    success: false,
    code: 'OTP_RATE_LIMITED',
    message: 'Too many OTP requests. Please wait before requesting another code.',
  },
});

export function validateBody<T extends ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return next(
        new BadRequestError('Validation failed', 'VALIDATION_ERROR', result.error.flatten().fieldErrors)
      );
    }
    req.body = result.data;
    next();
  };
}

export function globalErrorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      code: err.code,
      message: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: 'Invalid request input.',
      details: err.flatten().fieldErrors,
    });
  }

  if (typeof err === 'object' && err !== null && 'code' in err) {
    const prismaCode = (err as { code?: string }).code;
    if (prismaCode === 'P2002') {
      return res.status(409).json({
        success: false,
        code: 'DUPLICATE_RECORD',
        message: 'A record with this unique value already exists.',
      });
    }
    if (prismaCode === 'P2025') {
      return res.status(404).json({
        success: false,
        code: 'NOT_FOUND',
        message: 'Requested record was not found.',
      });
    }
    if (prismaCode === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        code: 'FILE_TOO_LARGE',
        message: 'Uploaded image exceeds the maximum allowed size of 5 MB.',
      });
    }
  }

  logger.error('Unhandled API error', err, { method: req.method, path: req.path });
  return res.status(500).json({
    success: false,
    code: 'INTERNAL_ERROR',
    message: 'An unexpected server error occurred. Please try again.',
  });
}
