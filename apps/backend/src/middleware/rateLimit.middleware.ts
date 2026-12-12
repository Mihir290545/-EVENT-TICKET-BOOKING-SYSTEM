import rateLimit from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { getRedisClient } from '../config/redis.js';

function createStore(prefix: string) {
  const redis = getRedisClient();
  if (!redis) {
    return undefined;
  }
  return new RedisStore({
    prefix: `vyora:rl:${prefix}:`,
    sendCommand: (...args: string[]) =>
      redis.call(args[0] as string, ...args.slice(1)) as Promise<never>,
  });
}

export function createApiRateLimiter() {
  return rateLimit({
    windowMs: 60 * 1000,
    limit: process.env.NODE_ENV === 'test' ? 10_000 : 300,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    store: createStore('api'),
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please slow down and try again shortly.',
      },
    },
  });
}

export function createIpLoginRateLimiter() {
  return rateLimit({
    windowMs: 60 * 1000,
    limit: process.env.NODE_ENV === 'test' ? 5000 : 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    store: createStore('login-ip'),
    message: {
      error: {
        code: 'IP_RATE_LIMITED',
        message: 'Too many login attempts from this network. Please wait a minute and try again.',
      },
    },
  });
}

export function createSensitiveAuthRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: process.env.NODE_ENV === 'test' ? 5000 : 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    store: createStore('auth-sensitive'),
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please try again later.',
      },
    },
  });
}
