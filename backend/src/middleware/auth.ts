import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';

export const CUSTOMER_COOKIE_NAME = 'rp_customer_session';
export const ADMIN_COOKIE_NAME = 'rp_admin_session';

interface JwtPayload {
  sub: string;
  role: 'CUSTOMER' | 'ADMIN';
  tv: number;
}

export interface AuthUser {
  id: string;
  role: 'CUSTOMER' | 'ADMIN';
  name: string;
  email: string | null;
  phone: string | null;
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
}

declare global {
  namespace Express {
    interface Request {
      customer?: AuthUser;
      admin?: AuthUser;
      rawBody?: Buffer;
    }
  }
}

export function signCustomerToken(user: { id: string; tokenVersion: number }): string {
  return jwt.sign(
    { sub: user.id, role: 'CUSTOMER', tv: user.tokenVersion } satisfies JwtPayload,
    env.JWT_CUSTOMER_SECRET,
    { expiresIn: '7d' }
  );
}

export function signAdminToken(admin: { id: string; tokenVersion: number }): string {
  return jwt.sign(
    { sub: admin.id, role: 'ADMIN', tv: admin.tokenVersion } satisfies JwtPayload,
    env.JWT_ADMIN_SECRET,
    { expiresIn: '8h' }
  );
}

export function setSessionCookie(res: Response, cookieName: string, token: string, maxAgeMs: number) {
  res.cookie(cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE,
    maxAge: maxAgeMs,
    path: '/',
  });
}

export function clearSessionCookie(res: Response, cookieName: string) {
  res.clearCookie(cookieName, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE,
    path: '/',
  });
}

function extractToken(req: Request, cookieName: string): string | null {
  const cookieToken = req.cookies?.[cookieName];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

async function resolveVerifiedUser(
  token: string,
  secret: string,
  expectedRole: 'CUSTOMER' | 'ADMIN'
): Promise<AuthUser | null> {
  try {
    const decoded = jwt.verify(token, secret) as JwtPayload;
    if (!decoded?.sub || decoded.role !== expectedRole) return null;

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: {
        id: true,
        role: true,
        name: true,
        email: true,
        phone: true,
        isEmailVerified: true,
        isPhoneVerified: true,
        tokenVersion: true,
      },
    });
    if (!user || user.role !== expectedRole || user.tokenVersion !== decoded.tv) {
      return null;
    }

    return {
      id: user.id,
      role: user.role as 'CUSTOMER' | 'ADMIN',
      name: user.name,
      email: user.email,
      phone: user.phone,
      isEmailVerified: user.isEmailVerified,
      isPhoneVerified: user.isPhoneVerified,
    };
  } catch {
    return null;
  }
}

export async function optionalCustomerAuth(req: Request, _res: Response, next: NextFunction) {
  const token = extractToken(req, CUSTOMER_COOKIE_NAME);
  if (token) {
    const user = await resolveVerifiedUser(token, env.JWT_CUSTOMER_SECRET, 'CUSTOMER');
    if (user) req.customer = user;
  }
  next();
}

export async function requireCustomerAuth(req: Request, _res: Response, next: NextFunction) {
  const token = extractToken(req, CUSTOMER_COOKIE_NAME);
  if (!token) {
    return next(new UnauthorizedError('Please sign in to your customer account.'));
  }
  const user = await resolveVerifiedUser(token, env.JWT_CUSTOMER_SECRET, 'CUSTOMER');
  if (!user) {
    return next(new UnauthorizedError('Your session has expired. Please sign in again.'));
  }
  req.customer = user;
  next();
}

export async function requireAdminAuth(req: Request, _res: Response, next: NextFunction) {
  const token = extractToken(req, ADMIN_COOKIE_NAME);
  if (!token) {
    return next(new UnauthorizedError('Admin authentication required.', 'ADMIN_UNAUTHORIZED'));
  }
  const admin = await resolveVerifiedUser(token, env.JWT_ADMIN_SECRET, 'ADMIN');
  if (!admin) {
    return next(new ForbiddenError('Invalid or expired admin session.', 'ADMIN_FORBIDDEN'));
  }
  req.admin = admin;
  next();
}
