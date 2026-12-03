import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { prisma } from './db/prisma.js';

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info(`RetroPods API server running on http://localhost:${env.PORT}`, {
    env: env.NODE_ENV,
    paymentProvider: env.PAYMENT_GATEWAY_PROVIDER,
    paymentEnv: env.PAYMENT_ENV,
  });
});

async function gracefulShutdown(signal: string) {
  logger.info(`Received ${signal}; closing RetroPods server...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
