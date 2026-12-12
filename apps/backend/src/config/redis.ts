import { Redis } from 'ioredis';
import { getEnv } from './env.js';
import { logger } from '../utils/logger.js';

let redisClient: Redis | null = null;
let redisReady = false;
let initialized = false;

export function getRedisClient(): Redis | null {
  if (initialized) {
    return redisReady ? redisClient : null;
  }
  initialized = true;

  const env = getEnv();
  if (!env.REDIS_URL || env.NODE_ENV === 'test') {
    return null;
  }

  try {
    redisClient = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: 1500,
      lazyConnect: true,
      retryStrategy: () => null,
    });

    redisClient.on('ready', () => {
      redisReady = true;
      logger.info('Redis connection ready');
    });

    redisClient.on('error', (err: Error) => {
      redisReady = false;
      logger.warn({ err: err.message }, 'Redis unavailable; using database fallback');
    });

    redisClient.on('end', () => {
      redisReady = false;
    });

    redisClient.connect().catch(() => {
      redisReady = false;
    });
  } catch {
    redisReady = false;
    redisClient = null;
  }

  return redisReady ? redisClient : null;
}

export async function closeRedis(): Promise<void> {
  if (redisClient) {
    try {
      await redisClient.quit();
    } catch {
      redisClient.disconnect();
    }
    redisClient = null;
    redisReady = false;
  }
  initialized = false;
}

export function isRedisAvailable(): boolean {
  return redisReady && redisClient !== null;
}
