import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { resetTestDb } from '../helpers/dbHelper.js';
import { setupTestEnv } from '../helpers/testEnv.js';

let app: ReturnType<typeof createApp>;

beforeAll(() => {
  setupTestEnv();
  app = createApp();
});

beforeEach(async () => {
  await resetTestDb();
  await request(app).post('/api/auth/register').send({
    name: 'Lockout Tester',
    email: 'lock@example.com',
    password: 'Password123',
  });
});

describe('Login Brute-Force Protection (3 failures -> 5 min cooldown)', () => {
  it('tracks 1st, 2nd, and 3rd failures, blocks 4th attempt during cooldown, and resets after success', async () => {
    const fail1 = await request(app)
      .post('/api/auth/login')
      .send({ email: 'lock@example.com', password: 'WrongPassword1' });
    expect(fail1.status).toBe(401);
    expect(fail1.body.error.message).toBe('Invalid email or password');

    const fail2 = await request(app)
      .post('/api/auth/login')
      .send({ email: 'lock@example.com', password: 'WrongPassword2' });
    expect(fail2.status).toBe(401);
    expect(fail2.body.error.message).toBe('Invalid email or password');

    const fail3 = await request(app)
      .post('/api/auth/login')
      .send({ email: 'lock@example.com', password: 'WrongPassword3' });
    expect(fail3.status).toBe(429);
    expect(fail3.body.error.code).toBe('LOGIN_COOLDOWN');

    // 4th attempt during cooldown even with VALID password must be rejected
    const duringCooldown = await request(app)
      .post('/api/auth/login')
      .send({ email: 'lock@example.com', password: 'Password123' });
    expect(duringCooldown.status).toBe(429);

    // Simulate cooldown expiry (> 5 minutes elapsed)
    const user = await prisma.user.findUniqueOrThrow({ where: { email: 'lock@example.com' } });
    await prisma.loginSecurity.update({
      where: { userId: user.id },
      data: { lockedUntil: new Date(Date.now() - 1000) },
    });

    // Login succeeds after cooldown and resets counter to 0
    const afterCooldown = await request(app)
      .post('/api/auth/login')
      .send({ email: 'lock@example.com', password: 'Password123' });
    expect(afterCooldown.status).toBe(200);

    const security = await prisma.loginSecurity.findUniqueOrThrow({ where: { userId: user.id } });
    expect(security.failedAttempts).toBe(0);
    expect(security.lockedUntil).toBeNull();
  });

  it('handles concurrent failed login attempts without bypassing the 3-attempt threshold', async () => {
    const attempts = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app)
          .post('/api/auth/login')
          .send({ email: 'lock@example.com', password: 'WrongPassword!' }),
      ),
    );

    const lockedResponses = attempts.filter((r) => r.status === 429);
    expect(lockedResponses.length).toBeGreaterThanOrEqual(1);

    const user = await prisma.user.findUniqueOrThrow({ where: { email: 'lock@example.com' } });
    const sec = await prisma.loginSecurity.findUniqueOrThrow({ where: { userId: user.id } });
    expect(sec.lockedUntil).not.toBeNull();
  });
});
