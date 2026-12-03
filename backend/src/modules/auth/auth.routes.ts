import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { prisma } from '../../db/prisma.js';
import { verifyGoogleIdToken } from '../../integrations/auth/google.verifier.js';
import { WhatsAppService } from '../../integrations/notifications/whatsapp.service.js';
import {
  clearSessionCookie,
  CUSTOMER_COOKIE_NAME,
  optionalCustomerAuth,
  requireCustomerAuth,
  setSessionCookie,
  signCustomerToken,
} from '../../middleware/auth.js';
import { customerAuthLimiter, otpRequestLimiter, validateBody } from '../../middleware/security.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
  UnauthorizedError,
  asyncHandler,
} from '../../utils/errors.js';
import { isValidIndianMobile, normalizeIndianPhone } from '../../utils/slug.js';

export const authRouter = Router();
const whatsappService = new WhatsAppService();
const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function serializeUser(user: {
  id: string;
  role: string;
  name: string;
  email: string | null;
  phone: string | null;
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  passwordHash?: string | null;
  googleId?: string | null;
}) {
  return {
    id: user.id,
    role: user.role,
    name: user.name,
    email: user.email,
    phone: user.phone,
    isEmailVerified: user.isEmailVerified,
    isPhoneVerified: user.isPhoneVerified,
    hasPassword: Boolean(user.passwordHash),
    hasGoogleLinked: Boolean(user.googleId),
  };
}

function hashOtp(phone: string, code: string): string {
  return crypto
    .createHmac('sha256', env.OTP_HMAC_SECRET)
    .update(`${phone}:${code}`)
    .digest('hex');
}

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Valid email address required').toLowerCase(),
  phone: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || isValidIndianMobile(v), 'Enter a valid 10-digit Indian mobile number'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(100)
    .regex(/[A-Za-z]/, 'Password must include a letter')
    .regex(/\d/, 'Password must include a number'),
});

authRouter.post(
  '/register',
  customerAuthLimiter,
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const { name, email, password } = req.body as z.infer<typeof registerSchema>;
    const normalizedPhone = req.body.phone ? normalizeIndianPhone(req.body.phone) : null;

    const existingEmail = await prisma.user.findUnique({ where: { email } });
    if (existingEmail) {
      throw new ConflictError('An account with this email already exists.');
    }
    if (normalizedPhone) {
      const existingPhone = await prisma.user.findUnique({ where: { phone: normalizedPhone } });
      if (existingPhone) {
        throw new ConflictError('An account with this mobile number already exists.');
      }
    }

    const passwordHash = await bcrypt.hash(password, 12);
    // Explicitly hardcode role: 'CUSTOMER' — never allow privilege escalation
    const user = await prisma.user.create({
      data: {
        role: 'CUSTOMER',
        name,
        email,
        phone: normalizedPhone,
        passwordHash,
      },
    });

    const token = signCustomerToken(user);
    setSessionCookie(res, CUSTOMER_COOKIE_NAME, token, SESSION_MAX_AGE_MS);
    res.status(201).json({ success: true, data: { user: serializeUser(user) } });
  })
);

const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1),
});

authRouter.post(
  '/login',
  customerAuthLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as z.infer<typeof loginSchema>;
    const user = await prisma.user.findUnique({ where: { email } });

    if (!user || user.role !== 'CUSTOMER' || !user.passwordHash) {
      throw new UnauthorizedError('Invalid email or password.');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new ForbiddenError(
        'Account temporarily locked due to failed login attempts. Try again later.',
        'ACCOUNT_LOCKED'
      );
    }

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) {
      const nextAttempts = user.failedLoginAttempts + 1;
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: nextAttempts,
          lockedUntil: nextAttempts >= 6 ? new Date(Date.now() + 15 * 60 * 1000) : null,
        },
      });
      throw new UnauthorizedError('Invalid email or password.');
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });

    const token = signCustomerToken(updated);
    setSessionCookie(res, CUSTOMER_COOKIE_NAME, token, SESSION_MAX_AGE_MS);
    res.json({ success: true, data: { user: serializeUser(updated) } });
  })
);

const otpRequestSchema = z.object({
  phone: z
    .string()
    .trim()
    .refine(isValidIndianMobile, 'Enter a valid 10-digit Indian mobile number.'),
});

authRouter.post(
  '/otp/request',
  otpRequestLimiter,
  validateBody(otpRequestSchema),
  asyncHandler(async (req, res) => {
    const phone = normalizeIndianPhone(req.body.phone);
    const existingAdmin = await prisma.user.findFirst({
      where: { phone, role: 'ADMIN' },
    });
    if (existingAdmin) {
      throw new ForbiddenError('OTP login is restricted to customer accounts.');
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashOtp(phone, code);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    let channel: 'WHATSAPP' | 'DEV_CONSOLE' | null = null;
    if (whatsappService.isConfigured()) {
      const waResult = await whatsappService.sendTextMessage(
        phone,
        `Your RetroPods login OTP is ${code}. It is valid for 5 minutes. Do not share it with anyone.`
      );
      if (waResult.status === 'SENT') {
        channel = 'WHATSAPP';
      } else {
        throw new ServiceUnavailableError(
          `Failed to send OTP via WhatsApp: ${waResult.error ?? 'Provider error'}`,
          'OTP_DELIVERY_FAILED'
        );
      }
    } else if (env.ALLOW_LOCAL_DEV_OTP_CONSOLE && env.NODE_ENV !== 'production') {
      channel = 'DEV_CONSOLE';
      console.log(`\n[RetroPods LOCAL DEV OTP] Mobile: +${phone} | OTP Code: ${code} (expires in 5m)\n`);
    } else {
      throw new ServiceUnavailableError(
        'Mobile OTP delivery is not configured yet. Configure WhatsApp Cloud API credentials (or enable ALLOW_LOCAL_DEV_OTP_CONSOLE=true strictly for local laptop testing).',
        'OTP_PROVIDER_NOT_CONFIGURED'
      );
    }

    await prisma.otpChallenge.create({
      data: {
        phone,
        codeHash,
        channel,
        expiresAt,
      },
    });

    res.json({
      success: true,
      data: {
        phone,
        channel,
        expiresInSeconds: 300,
        message:
          channel === 'WHATSAPP'
            ? 'OTP sent to your WhatsApp mobile number.'
            : 'Local dev console OTP generated (check backend terminal; not returned in HTTP).',
      },
    });
  })
);

const otpVerifySchema = z.object({
  phone: z.string().trim().refine(isValidIndianMobile, 'Invalid mobile number'),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit OTP code'),
  name: z.string().trim().min(2).max(80).optional(),
});

authRouter.post(
  '/otp/verify',
  customerAuthLimiter,
  validateBody(otpVerifySchema),
  asyncHandler(async (req, res) => {
    const phone = normalizeIndianPhone(req.body.phone);
    const { code, name } = req.body as z.infer<typeof otpVerifySchema>;

    const challenge = await prisma.otpChallenge.findFirst({
      where: {
        phone,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!challenge) {
      throw new UnauthorizedError('OTP expired or not found. Request a new code.');
    }

    if (challenge.attempts >= 5) {
      throw new ForbiddenError('Maximum OTP verification attempts exceeded. Request a new OTP.');
    }

    const expectedHash = hashOtp(phone, code);
    const a = Buffer.from(challenge.codeHash, 'hex');
    const b = Buffer.from(expectedHash, 'hex');
    const isValid = a.length === b.length && crypto.timingSafeEqual(a, b);

    if (!isValid) {
      await prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      throw new UnauthorizedError('Incorrect OTP code.');
    }

    await prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: new Date() },
    });

    let user = await prisma.user.findUnique({ where: { phone } });
    if (user && user.role === 'ADMIN') {
      throw new ForbiddenError('Admin accounts must sign in through the admin portal.');
    }

    if (!user) {
      user = await prisma.user.create({
        data: {
          role: 'CUSTOMER',
          name: name?.trim() || `Customer ${phone.slice(-4)}`,
          phone,
          isPhoneVerified: true,
        },
      });
    } else if (!user.isPhoneVerified) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { isPhoneVerified: true },
      });
    }

    const token = signCustomerToken(user);
    setSessionCookie(res, CUSTOMER_COOKIE_NAME, token, SESSION_MAX_AGE_MS);
    res.json({ success: true, data: { user: serializeUser(user) } });
  })
);

const googleSchema = z.object({
  idToken: z.string().min(20),
});

authRouter.post(
  '/google',
  customerAuthLimiter,
  validateBody(googleSchema),
  asyncHandler(async (req, res) => {
    const profile = await verifyGoogleIdToken(req.body.idToken);

    let user = await prisma.user.findFirst({
      where: {
        OR: [{ googleId: profile.googleId }, { email: profile.email }],
      },
    });

    if (user && user.role === 'ADMIN') {
      throw new ForbiddenError('Admin accounts cannot sign in via Google customer login.');
    }

    if (!user) {
      user = await prisma.user.create({
        data: {
          role: 'CUSTOMER',
          name: profile.name,
          email: profile.email,
          googleId: profile.googleId,
          isEmailVerified: profile.emailVerified,
        },
      });
    } else {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          googleId: user.googleId ?? profile.googleId,
          isEmailVerified: user.isEmailVerified || profile.emailVerified,
        },
      });
    }

    const token = signCustomerToken(user);
    setSessionCookie(res, CUSTOMER_COOKIE_NAME, token, SESSION_MAX_AGE_MS);
    res.json({ success: true, data: { user: serializeUser(user) } });
  })
);

authRouter.post('/logout', (_req, res) => {
  clearSessionCookie(res, CUSTOMER_COOKIE_NAME);
  res.json({ success: true });
});

authRouter.get(
  '/me',
  optionalCustomerAuth,
  asyncHandler(async (req, res) => {
    if (!req.customer) {
      return res.json({ success: true, data: { user: null, addresses: [] } });
    }
    const [user, addresses] = await Promise.all([
      prisma.user.findUnique({ where: { id: req.customer.id } }),
      prisma.address.findMany({
        where: { userId: req.customer.id },
        orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }],
      }),
    ]);
    res.json({
      success: true,
      data: {
        user: user ? serializeUser(user) : null,
        addresses,
      },
    });
  })
);

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().toLowerCase().optional().nullable(),
  phone: z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine((v) => !v || isValidIndianMobile(v), 'Enter a valid 10-digit Indian mobile number'),
});

authRouter.patch(
  '/me',
  requireCustomerAuth,
  validateBody(updateProfileSchema),
  asyncHandler(async (req, res) => {
    const userId = req.customer!.id;
    const { name, email, phone } = req.body as z.infer<typeof updateProfileSchema>;
    const normalizedPhone = phone ? normalizeIndianPhone(phone) : null;

    if (email) {
      const taken = await prisma.user.findFirst({ where: { email, NOT: { id: userId } } });
      if (taken) throw new ConflictError('Email is already associated with another account.');
    }
    if (normalizedPhone) {
      const taken = await prisma.user.findFirst({
        where: { phone: normalizedPhone, NOT: { id: userId } },
      });
      if (taken) throw new ConflictError('Phone number is already associated with another account.');
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        name,
        ...(email !== undefined ? { email: email || null } : {}),
        ...(phone !== undefined ? { phone: normalizedPhone } : {}),
      },
    });

    logger.info('Customer profile updated', { userId });
    res.json({ success: true, data: { user: serializeUser(updated) } });
  })
);

const changePasswordSchema = z.object({
  currentPassword: z.string().optional(),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .max(100)
    .regex(/[A-Za-z]/, 'Include at least one letter')
    .regex(/\d/, 'Include at least one number'),
});

authRouter.post(
  '/change-password',
  requireCustomerAuth,
  validateBody(changePasswordSchema),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.customer!.id } });
    if (!user) throw new NotFoundError('User not found');

    if (user.passwordHash) {
      if (!req.body.currentPassword) {
        throw new BadRequestError('Current password is required.');
      }
      const ok = await bcrypt.compare(req.body.currentPassword, user.passwordHash);
      if (!ok) throw new UnauthorizedError('Current password is incorrect.');
    }

    const passwordHash = await bcrypt.hash(req.body.newPassword, 12);
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, tokenVersion: { increment: 1 } },
    });

    const token = signCustomerToken(updated);
    setSessionCookie(res, CUSTOMER_COOKIE_NAME, token, SESSION_MAX_AGE_MS);
    res.json({ success: true, message: 'Password updated successfully.' });
  })
);

const addressSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  phone: z.string().trim().refine(isValidIndianMobile, 'Valid 10-digit Indian mobile number required'),
  line1: z.string().trim().min(4).max(150),
  line2: z.string().trim().max(150).optional().nullable(),
  landmark: z.string().trim().max(100).optional().nullable(),
  city: z.string().trim().min(2).max(60),
  state: z.string().trim().min(2).max(60),
  pinCode: z.string().trim().regex(/^[1-9]\d{5}$/, 'Valid 6-digit PIN code required'),
  isDefault: z.boolean().optional().default(false),
});

authRouter.get(
  '/addresses',
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    const addresses = await prisma.address.findMany({
      where: { userId: req.customer!.id },
      orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }],
    });
    res.json({ success: true, data: addresses });
  })
);

authRouter.post(
  '/addresses',
  requireCustomerAuth,
  validateBody(addressSchema),
  asyncHandler(async (req, res) => {
    const userId = req.customer!.id;
    const body = req.body as z.infer<typeof addressSchema>;
    const normalizedPhone = normalizeIndianPhone(body.phone);

    const created = await prisma.$transaction(async (tx) => {
      const existingCount = await tx.address.count({ where: { userId } });
      const shouldBeDefault = body.isDefault || existingCount === 0;
      if (shouldBeDefault) {
        await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
      }
      return tx.address.create({
        data: {
          userId,
          fullName: body.fullName,
          phone: normalizedPhone,
          line1: body.line1,
          line2: body.line2 || null,
          landmark: body.landmark || null,
          city: body.city,
          state: body.state,
          pinCode: body.pinCode,
          isDefault: shouldBeDefault,
        },
      });
    });

    res.status(201).json({ success: true, data: created });
  })
);

authRouter.patch(
  '/addresses/:id',
  requireCustomerAuth,
  validateBody(addressSchema),
  asyncHandler(async (req, res) => {
    const userId = req.customer!.id;
    const existing = await prisma.address.findFirst({
      where: { id: req.params.id, userId },
    });
    if (!existing) throw new NotFoundError('Address not found.');
    const body = req.body as z.infer<typeof addressSchema>;

    const updated = await prisma.$transaction(async (tx) => {
      if (body.isDefault) {
        await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
      }
      return tx.address.update({
        where: { id: existing.id },
        data: {
          fullName: body.fullName,
          phone: normalizeIndianPhone(body.phone),
          line1: body.line1,
          line2: body.line2 || null,
          landmark: body.landmark || null,
          city: body.city,
          state: body.state,
          pinCode: body.pinCode,
          isDefault: body.isDefault,
        },
      });
    });

    res.json({ success: true, data: updated });
  })
);

authRouter.delete(
  '/addresses/:id',
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    const existing = await prisma.address.findFirst({
      where: { id: req.params.id, userId: req.customer!.id },
    });
    if (!existing) throw new NotFoundError('Address not found.');
    await prisma.address.delete({ where: { id: existing.id } });
    res.json({ success: true });
  })
);
