import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load backend/.env first, falling back to root .env if present
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const booleanFlag = z
  .string()
  .optional()
  .transform((v) => v === 'true' || v === '1');

const vercelDefaultOrigin = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : null;

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  APP_URL: z.string().url().default(vercelDefaultOrigin ?? 'http://localhost:5173'),
  BACKEND_URL: z.string().url().default(vercelDefaultOrigin ?? 'http://localhost:4000'),
  CORS_ORIGIN: z.string().default(vercelDefaultOrigin ?? 'http://localhost:5173'),
  DATABASE_URL: z.string().min(1).default('file:./dev.db'),

  JWT_CUSTOMER_SECRET: z
    .string()
    .min(16)
    .default('retropods-dev-customer-jwt-secret-change-in-prod-982341'),
  JWT_ADMIN_SECRET: z
    .string()
    .min(16)
    .default('retropods-dev-admin-jwt-secret-change-in-prod-471923'),
  OTP_HMAC_SECRET: z
    .string()
    .min(16)
    .default('retropods-dev-otp-hmac-secret-change-in-prod-734912'),
  COOKIE_SECURE: booleanFlag,

  ADMIN_NAME: z.string().min(1).default('RetroPods Administrator'),
  ADMIN_EMAIL: z.string().email().default('admin@retropods.in'),
  ADMIN_INITIAL_PASSWORD: z.string().min(8).default('ChangeMe!RetroPods2026'),

  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  ALLOW_LOCAL_DEV_OTP_CONSOLE: booleanFlag,

  PAYMENT_GATEWAY_PROVIDER: z.enum(['cashfree', 'razorpay']).default('cashfree'),
  PAYMENT_ENV: z.enum(['sandbox', 'live']).default('sandbox'),

  CASHFREE_APP_ID: z.string().optional().default(''),
  CASHFREE_SECRET_KEY: z.string().optional().default(''),
  CASHFREE_API_VERSION: z.string().optional().default('2023-08-01'),

  RAZORPAY_KEY_ID: z.string().optional().default(''),
  RAZORPAY_KEY_SECRET: z.string().optional().default(''),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default(''),

  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  CLOUDINARY_FOLDER: z.string().optional().default('retropods/products'),

  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().optional().default(587),
  SMTP_SECURE: booleanFlag,
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  EMAIL_FROM: z.string().optional().default('RetroPods <orders@retropods.in>'),

  WHATSAPP_SUPPORT_NUMBER: z.string().optional().default('919999999999'),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional().default(''),
  WHATSAPP_ACCESS_TOKEN: z.string().optional().default(''),
  WHATSAPP_API_VERSION: z.string().optional().default('v21.0'),

  SHIPROCKET_EMAIL: z.string().optional().default(''),
  SHIPROCKET_PASSWORD: z.string().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  throw new Error('Invalid environment configuration');
}

export const env = parsed.data;

if (env.NODE_ENV === 'production') {
  const weakDefaults = [
    env.JWT_CUSTOMER_SECRET.includes('change-in-prod'),
    env.JWT_ADMIN_SECRET.includes('change-in-prod'),
    env.OTP_HMAC_SECRET.includes('change-in-prod'),
    env.ADMIN_INITIAL_PASSWORD === 'ChangeMe!RetroPods2026',
  ];
  if (weakDefaults.some(Boolean)) {
    throw new Error('Production environment detected with default secrets/passwords. Configure strong secrets in .env.');
  }
}

export function getIntegrationsStatus() {
  const cashfreeConfigured = Boolean(env.CASHFREE_APP_ID && env.CASHFREE_SECRET_KEY);
  const razorpayConfigured = Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
  const activeGatewayConfigured =
    env.PAYMENT_GATEWAY_PROVIDER === 'cashfree' ? cashfreeConfigured : razorpayConfigured;

  return {
    payment: {
      activeProvider: env.PAYMENT_GATEWAY_PROVIDER,
      environment: env.PAYMENT_ENV,
      configured: activeGatewayConfigured,
      providers: {
        cashfree: { configured: cashfreeConfigured, mode: env.PAYMENT_ENV },
        razorpay: {
          configured: razorpayConfigured,
          webhookConfigured: Boolean(env.RAZORPAY_WEBHOOK_SECRET),
          mode: env.PAYMENT_ENV,
        },
      },
    },
    cloudinary: {
      configured: Boolean(
        env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET
      ),
    },
    email: {
      configured: Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS),
    },
    whatsappCloud: {
      configured: Boolean(env.WHATSAPP_PHONE_NUMBER_ID && env.WHATSAPP_ACCESS_TOKEN),
      supportNumberConfigured: Boolean(env.WHATSAPP_SUPPORT_NUMBER),
    },
    googleAuth: {
      configured: Boolean(env.GOOGLE_CLIENT_ID),
    },
    shiprocket: {
      configured: Boolean(env.SHIPROCKET_EMAIL && env.SHIPROCKET_PASSWORD),
      mode: env.SHIPROCKET_EMAIL && env.SHIPROCKET_PASSWORD ? 'api_ready' : 'manual',
    },
  };
}
