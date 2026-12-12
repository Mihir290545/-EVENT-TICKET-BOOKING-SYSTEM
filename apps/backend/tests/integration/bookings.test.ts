import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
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

describe('Bookings, Price Integrity, Concurrency & Cancellation', () => {
  it('calculates total strictly from PostgreSQL price and rejects price tampering', async () => {
    const user = await createTestUser(app);
    const admin = await createTestAdmin();

    const eventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        eventCode: 'VYR-PRICE-01',
        name: 'Candlelight Strings',
        description: 'Classical quartet recital.',
        venue: 'Jamshed Bhabha Theatre',
        category: 'CONCERT',
        eventDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
        ticketPrice: 500,
        totalCapacity: 10,
      });

    const eventId = eventRes.body.event.id as string;

    // Attempted price tampering must be rejected
    const tampered = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ tickets: 2, ticketPrice: 1, totalPrice: 2 });
    expect(tampered.status).toBe(400);

    const valid = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ tickets: 2 });
    expect(valid.status).toBe(201);
    expect(valid.body.booking.ticketCount).toBe(2);
    expect(valid.body.booking.unitPricePaise).toBe(50000);
    expect(valid.body.booking.totalPricePaise).toBe(100000);
    // Paid event must NOT issue valid entry passes until payment is verified
    expect(valid.body.booking.status).toBe('PENDING_PAYMENT');
    expect(valid.body.booking.tickets).toHaveLength(0);

    const eventAfter = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
    expect(eventAfter.seatsAvailable).toBe(8);
  });

  it('prevents overselling under simultaneous concurrent booking requests', async () => {
    const admin = await createTestAdmin();
    const user1 = await createTestUser(app, 'u1@example.com');
    const user2 = await createTestUser(app, 'u2@example.com');

    const eventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        eventCode: 'VYR-RACE-01',
        name: 'Limited Salon Night',
        description: 'Only 3 seats available for concurrency verification.',
        venue: 'Studio 4',
        category: 'WORKSHOP',
        eventDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
        ticketPrice: 750,
        totalCapacity: 3,
      });
    const eventId = eventRes.body.event.id as string;

    // 8 simultaneous requests each trying to book 1 seat on a 3-seat event
    const requests = Array.from({ length: 8 }, (_, idx) => {
      const token = idx % 2 === 0 ? user1.accessToken : user2.accessToken;
      return request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${token}`)
        .send({ tickets: 1 });
    });

    const responses = await Promise.all(requests);
    const successes = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);

    expect(successes).toHaveLength(3);
    expect(conflicts).toHaveLength(5);

    const eventAfter = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
    expect(eventAfter.seatsAvailable).toBe(0);
  });

  it('rejects booking for past events', async () => {
    const user = await createTestUser(app);
    const pastEvent = await prisma.event.create({
      data: {
        eventCode: 'VYR-PAST-01',
        name: 'Yesterday Gala',
        description: 'Already elapsed event.',
        venue: 'Old Hall',
        category: 'CONCERT',
        eventDate: new Date(Date.now() - 60 * 60 * 1000),
        ticketPricePaise: 50000,
        totalCapacity: 20,
        seatsAvailable: 20,
      },
    });

    const res = await request(app)
      .post(`/api/events/${pastEvent.id}/book`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ tickets: 1 });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/already started|past/i);
  });

  it('enforces ownership, prevents double cancellation, and restores seats exactly once under concurrency', async () => {
    const admin = await createTestAdmin();
    const owner = await createTestUser(app, 'owner@example.com');
    const intruder = await createTestUser(app, 'intruder@example.com');

    const eventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        eventCode: 'VYR-CXL-01',
        name: 'Evening Opera',
        description: 'Verifying cancellation atomicity and ownership.',
        venue: 'Grand Auditorium',
        category: 'THEATRE',
        eventDate: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString(),
        ticketPrice: 1000,
        totalCapacity: 10,
      });
    const eventId = eventRes.body.event.id as string;

    const bookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ tickets: 4 });
    const bookingId = bookRes.body.booking.id as string;

    // Intruder cannot cancel owner's booking (IDOR prevention)
    const intruderCancel = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${intruder.accessToken}`);
    expect(intruderCancel.status).toBe(403);

    // Concurrent cancellation requests by owner must succeed ONLY once
    const [c1, c2] = await Promise.all([
      request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${owner.accessToken}`),
      request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${owner.accessToken}`),
    ]);

    const statuses = [c1.status, c2.status].sort();
    expect(statuses).toEqual([200, 409]);

    const eventAfter = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
    expect(eventAfter.seatsAvailable).toBe(10);
  });
});
