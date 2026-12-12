import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { flushEmailQueue } from '../../src/jobs/email.queue.js';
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

describe('Email Notification Module & Failure Resilience', () => {
  it('completes booking even when email transport fails and records FAILED notification status', async () => {
    const admin = await createTestAdmin();
    const user = await createTestUser(app, 'mail@example.com');

    const eventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        eventCode: 'VYR-MAIL-01',
        name: 'Garden Symphony',
        description: 'Open-air classical recital.',
        venue: 'Botanical Lawn',
        category: 'CONCERT',
        eventDate: new Date(Date.now() + 6 * 24 * 60 * 60 * 1000).toISOString(),
        ticketPrice: 900,
        totalCapacity: 40,
      });

    // Force email provider error via mock transport override
    const emailService = await import('../../src/services/email.service.js');
    const spy = vi
      .spyOn(emailService, 'deliverEmailViaTransport')
      .mockRejectedValue(new Error('SMTP connection refused'));

    const bookRes = await request(app)
      .post(`/api/events/${eventRes.body.event.id}/book`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ tickets: 2 });

    expect(bookRes.status).toBe(201);
    await flushEmailQueue();

    const notifications = await prisma.notification.findMany({
      where: { userId: user.id, type: 'BOOKING_CONFIRMED' },
    });
    expect(notifications).toHaveLength(1);
    expect(notifications[0]?.status).toBe('FAILED');
    expect(notifications[0]?.lastError).toContain('SMTP connection refused');

    spy.mockRestore();
  });
});
