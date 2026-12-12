import { Router } from 'express';
import { prisma } from '../config/prisma.js';
import { isRedisAvailable } from '../config/redis.js';

export function createHealthRouter(): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'vyora-api',
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/ready', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.status(200).json({
        status: 'ready',
        database: 'connected',
        redis: isRedisAvailable() ? 'connected' : 'fallback_db',
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(503).json({
        status: 'unavailable',
        database: 'disconnected',
        timestamp: new Date().toISOString(),
      });
    }
  });

  return router;
}
