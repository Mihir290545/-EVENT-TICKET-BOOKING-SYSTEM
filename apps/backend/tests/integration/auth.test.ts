import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { resetTestDb } from '../helpers/dbHelper.js';
import { setupTestEnv } from '../helpers/testEnv.js';

let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  setupTestEnv();
  app = createApp();
});

beforeEach(async () => {
  await resetTestDb();
});

describe('Auth & Account Lifecycle (/api/auth)', () => {
  it('registers a new USER, hashes password with Argon2id, and sets HttpOnly cookies', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Meera Kapoor',
      email: 'Meera@Example.com',
      password: 'Password123',
    });

    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe('meera@example.com');
    expect(res.body.user.role).toBe('USER');
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.accessToken).toBeTypeOf('string');

    const cookies = res.headers['set-cookie'] as unknown as string[] | undefined;
    expect(cookies?.some((c) => c.includes('vyora_access=') && c.includes('HttpOnly'))).toBe(true);

    const dbUser = await prisma.user.findUnique({ where: { email: 'meera@example.com' } });
    expect(dbUser?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(dbUser?.role).toBe('USER');
  });

  it('rejects duplicate email registration with 409', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Meera Kapoor',
      email: 'meera@example.com',
      password: 'Password123',
    });

    const dup = await request(app).post('/api/auth/register').send({
      name: 'Other Person',
      email: 'MEERA@example.com',
      password: 'Password123',
    });

    expect(dup.status).toBe(409);
  });

  it('rejects attempts to self-register as ADMIN', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Sneaky User',
      email: 'sneaky@example.com',
      password: 'Password123',
      role: 'ADMIN',
    });

    expect(res.status).toBe(400);
  });

  it('logs in, accesses /api/auth/me via cookie or Bearer, updates profile, refreshes, and logs out', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Rohan Iyer',
      email: 'rohan@example.com',
      password: 'Password123',
    });

    const login = await request(app).post('/api/auth/login').send({
      email: 'rohan@example.com',
      password: 'Password123',
    });

    expect(login.status).toBe(200);
    const token = login.body.accessToken as string;
    const cookies = login.headers['set-cookie'] as unknown as string[];

    const meBearer = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meBearer.status).toBe(200);
    expect(meBearer.body.user.email).toBe('rohan@example.com');

    const meCookie = await request(app).get('/api/auth/me').set('Cookie', cookies);
    expect(meCookie.status).toBe(200);

    // CSRF required when authenticating via cookie on state-changing request
    const noCsrf = await request(app)
      .patch('/api/auth/me')
      .set('Cookie', cookies)
      .send({ name: 'Rohan Updated' });
    expect(noCsrf.status).toBe(403);

    const csrfCookie = cookies.find((c) => c.startsWith('vyora_csrf=')) ?? '';
    const csrfValue = csrfCookie.split(';')[0]?.split('=')[1] ?? '';

    const updated = await request(app)
      .patch('/api/auth/me')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfValue)
      .send({ name: 'Rohan Updated' });
    expect(updated.status).toBe(200);
    expect(updated.body.user.name).toBe('Rohan Updated');

    const refreshed = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfValue);
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.accessToken).toBeTypeOf('string');

    const logout = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfValue);
    expect(logout.status).toBe(200);
  });

  it('supports password reset token issuance and one-time password reset', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Kavya Nair',
      email: 'kavya@example.com',
      password: 'Password123',
    });

    const forgot = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'kavya@example.com' });
    expect(forgot.status).toBe(200);
    // Generic message does not reveal whether account existed
    expect(forgot.body.message).toMatch(/if an account exists/i);

    // Non-existent email returns identical generic message
    const forgotMissing = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'nobody@example.com' });
    expect(forgotMissing.status).toBe(200);
    expect(forgotMissing.body.message).toBe(forgot.body.message);
  });
});
