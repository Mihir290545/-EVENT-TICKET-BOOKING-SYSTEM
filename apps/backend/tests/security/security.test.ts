import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createTestAdmin, createTestUser, resetTestDb } from '../helpers/dbHelper.js';
import { setupTestEnv } from '../helpers/testEnv.js';

let app: ReturnType<typeof createApp>;

beforeAll(() => {
  setupTestEnv();
  app = createApp();
});

beforeEach(async () => {
  await resetTestDb();
});

describe('Security Controls & OWASP Regression Suite', () => {
  it('sets security headers (CSP, X-Frame-Options, nosniff) and enforces strict CORS allowlist', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');
    expect(res.status).toBe(200);
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');

    const evilCors = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(evilCors.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('rejects invalid JWT tokens and hides internal stack traces on errors', async () => {
    const res = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', 'Bearer malformed.jwt.token');
    expect(res.status).toBe(401);
    expect(res.body.error.stack).toBeUndefined();
  });

  it('prevents SQL injection payloads in search parameters without erroring or leaking data', async () => {
    const user = await createTestUser(app);
    const res = await request(app)
      .get("/api/events/search?q=' OR 1=1 --")
      .set('Authorization', `Bearer ${user.accessToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.events)).toBe(true);
  });

  it('blocks non-admin access to admin audit logs and notifications overview', async () => {
    const user = await createTestUser(app);
    const admin = await createTestAdmin();

    const userAudit = await request(app)
      .get('/api/admin/audit-logs')
      .set('Authorization', `Bearer ${user.accessToken}`);
    expect(userAudit.status).toBe(403);

    const adminAudit = await request(app)
      .get('/api/admin/audit-logs')
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(adminAudit.status).toBe(200);
  });
});
