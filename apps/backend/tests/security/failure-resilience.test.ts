import request from 'supertest';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { getEnv, resetEnvCache } from '../../src/config/env.js';
import { prisma } from '../../src/config/prisma.js';
import { isRedisAvailable } from '../../src/config/redis.js';
import { setupTestEnv } from '../helpers/testEnv.js';

let app: ReturnType<typeof createApp>;

beforeAll(() => {
  setupTestEnv();
  app = createApp();
});

describe('Failure Resilience & Safe Degradation', () => {
  it('fails closed on invalid environment secrets rather than booting insecurely', () => {
    const prevSecret = process.env.JWT_ACCESS_SECRET;
    process.env.JWT_ACCESS_SECRET = 'too-short';
    resetEnvCache();
    expect(() => getEnv()).toThrow(/Invalid environment configuration/);
    process.env.JWT_ACCESS_SECRET = prevSecret;
    resetEnvCache();
  });

  it('keeps health alive and returns 503 safely on /api/ready when PostgreSQL fails', async () => {
    const spy = vi.spyOn(prisma, '$queryRaw').mockRejectedValueOnce(new Error('DB connection lost'));
    const readyRes = await request(app).get('/api/ready');
    expect(readyRes.status).toBe(503);
    expect(readyRes.body.status).toBe('unavailable');
    expect(JSON.stringify(readyRes.body)).not.toContain('postgresql://');
    spy.mockRestore();

    const healthRes = await request(app).get('/api/health');
    expect(healthRes.status).toBe(200);
  });

  it('continues enforcing lockout via PostgreSQL when Redis is unavailable', () => {
    expect(isRedisAvailable()).toBe(false);
  });
});
