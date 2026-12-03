import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { logger } from '../../config/logger.js';
import { prisma } from '../../db/prisma.js';
import {
  ADMIN_COOKIE_NAME,
  clearSessionCookie,
  requireAdminAuth,
  setSessionCookie,
  signAdminToken,
} from '../../middleware/auth.js';
import { adminLoginLimiter, validateBody } from '../../middleware/security.js';
import { ForbiddenError, UnauthorizedError, asyncHandler } from '../../utils/errors.js';

export const adminAuthRouter = Router();
const ADMIN_SESSION_MAX_AGE_MS = 8 * 60 * 60 * 1000;

const adminLoginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1),
});

// NOTE: There is intentionally NO public admin registration route.
// Only the single predefined admin account seeded via environment variables may exist.

adminAuthRouter.post(
  '/login',
  adminLoginLimiter,
  validateBody(adminLoginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as z.infer<typeof adminLoginSchema>;
    const admin = await prisma.user.findUnique({ where: { email } });

    if (!admin || admin.role !== 'ADMIN' || !admin.passwordHash) {
      logger.warn('Failed admin login attempt (unknown or non-admin email)', { email });
      throw new UnauthorizedError('Invalid administrator credentials.', 'ADMIN_INVALID_CREDENTIALS');
    }

    if (admin.lockedUntil && admin.lockedUntil > new Date()) {
      throw new ForbiddenError(
        'Admin account temporarily locked due to repeated failed attempts. Try again later.',
        'ADMIN_ACCOUNT_LOCKED'
      );
    }

    const valid = await bcrypt.compare(password, admin.passwordHash);
    if (!valid) {
      const attempts = admin.failedLoginAttempts + 1;
      await prisma.user.update({
        where: { id: admin.id },
        data: {
          failedLoginAttempts: attempts,
          lockedUntil: attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null,
        },
      });
      logger.warn('Failed admin login attempt (bad password)', { adminId: admin.id, attempts });
      throw new UnauthorizedError('Invalid administrator credentials.', 'ADMIN_INVALID_CREDENTIALS');
    }

    const verified = await prisma.user.update({
      where: { id: admin.id },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });

    const token = signAdminToken(verified);
    setSessionCookie(res, ADMIN_COOKIE_NAME, token, ADMIN_SESSION_MAX_AGE_MS);
    logger.info('Admin authenticated', { adminId: verified.id });

    res.json({
      success: true,
      data: {
        admin: {
          id: verified.id,
          name: verified.name,
          email: verified.email,
          role: verified.role,
        },
      },
    });
  })
);

adminAuthRouter.post('/logout', (_req, res) => {
  clearSessionCookie(res, ADMIN_COOKIE_NAME);
  res.json({ success: true });
});

adminAuthRouter.get(
  '/me',
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: { admin: req.admin } });
  })
);

const adminChangePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z
    .string()
    .min(10, 'Admin password must be at least 10 characters')
    .max(128)
    .regex(/[A-Z]/, 'Include at least one uppercase letter')
    .regex(/[a-z]/, 'Include at least one lowercase letter')
    .regex(/\d/, 'Include at least one number')
    .regex(/[^A-Za-z0-9]/, 'Include at least one special character'),
});

adminAuthRouter.post(
  '/change-password',
  requireAdminAuth,
  validateBody(adminChangePasswordSchema),
  asyncHandler(async (req, res) => {
    const admin = await prisma.user.findUnique({ where: { id: req.admin!.id } });
    if (!admin || admin.role !== 'ADMIN' || !admin.passwordHash) {
      throw new UnauthorizedError('Administrator not found.');
    }

    const ok = await bcrypt.compare(req.body.currentPassword, admin.passwordHash);
    if (!ok) {
      throw new UnauthorizedError('Current password is incorrect.');
    }

    const newHash = await bcrypt.hash(req.body.newPassword, 12);
    const updated = await prisma.user.update({
      where: { id: admin.id },
      data: {
        passwordHash: newHash,
        tokenVersion: { increment: 1 },
      },
    });

    const freshToken = signAdminToken(updated);
    setSessionCookie(res, ADMIN_COOKIE_NAME, freshToken, ADMIN_SESSION_MAX_AGE_MS);
    logger.info('Admin password changed and sessions rotated', { adminId: updated.id });

    res.json({ success: true, message: 'Admin password updated and active sessions rotated.' });
  })
);

adminAuthRouter.use((_req, res) => {
  res.status(404).json({
    success: false,
    code: 'ENDPOINT_NOT_FOUND',
    message: 'Admin auth endpoint does not exist. Admin registration is disabled.',
  });
});
