import { createApp } from './app.js';
import { getEnv } from './config/env.js';
import { prisma } from './config/prisma.js';
import { closeRedis, getRedisClient } from './config/redis.js';
import { flushEmailQueue } from './jobs/email.queue.js';
import { releaseExpiredPaymentHolds } from './services/payment.service.js';
import { logger } from './utils/logger.js';

async function bootstrap(): Promise<void> {
  const env = getEnv();
  getRedisClient();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'VYORA backend API listening');
  });

  server.requestTimeout = 15_000;
  server.headersTimeout = 16_000;

  const holdReaper = setInterval(() => {
    void releaseExpiredPaymentHolds().catch((err) => {
      logger.warn({ err: err instanceof Error ? err.message : 'unknown' }, 'Hold reaper cycle failed');
    });
  }, 30_000);
  holdReaper.unref();

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Graceful shutdown started');
    clearInterval(holdReaper);
    server.close(async () => {
      await flushEmailQueue();
      await closeRedis();
      await prisma.$disconnect();
      logger.info('VYORA backend API stopped cleanly');
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error({ err: err instanceof Error ? err.message : 'unknown' }, 'Failed to start server');
  process.exit(1);
});
