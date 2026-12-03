import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Request } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import helmet from 'helmet';
import { env } from './config/env.js';
import {
  allowedOrigins,
  csrfOriginProtection,
  generalApiLimiter,
  globalErrorHandler,
} from './middleware/security.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { adminAuthRouter } from './modules/admin/adminAuth.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { cartRouter } from './modules/cart/cart.routes.js';
import { checkoutRouter } from './modules/checkout/checkout.routes.js';
import { ordersRouter } from './modules/orders/orders.routes.js';
import { paymentsRouter } from './modules/payments/payments.routes.js';
import { productsRouter } from './modules/products/products.routes.js';
import { reviewsRouter } from './modules/reviews/reviews.routes.js';
import { storeRouter } from './modules/store/store.routes.js';
import { wishlistRouter } from './modules/wishlist/wishlist.routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
      contentSecurityPolicy: false,
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.has(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    })
  );

  app.use(compression());
  app.use(cookieParser());

  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as Request).rawBody = buf;
      },
    })
  );
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  app.use('/api', generalApiLimiter);
  app.use(csrfOriginProtection);

  app.get('/api/health', (_req, res) => {
    res.json({
      success: true,
      service: 'retropods-backend',
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/store', storeRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/admin/auth', adminAuthRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/products', productsRouter);
  app.use('/api/wishlist', wishlistRouter);
  app.use('/api/cart', cartRouter);
  app.use('/api/reviews', reviewsRouter);
  app.use('/api/checkout', checkoutRouter);
  app.use('/api/payments', paymentsRouter);
  app.use('/api/orders', ordersRouter);

  app.use('/api/*', (_req, res) => {
    res.status(404).json({
      success: false,
      code: 'ENDPOINT_NOT_FOUND',
      message: 'API route not found.',
    });
  });

  // In single-host Node production deployments (outside Vercel CDN), serve built frontend assets if present
  if (env.NODE_ENV === 'production' && process.env.VERCEL !== '1') {
    const distDir = path.resolve(__dirname, '../../../frontend/dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.use(globalErrorHandler);
  return app;
}
