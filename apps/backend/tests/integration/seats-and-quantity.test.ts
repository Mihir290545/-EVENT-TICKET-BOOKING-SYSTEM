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

describe('Seat Integrity & Ticket Quantity Limits (No 20-Ticket Cap)', () => {
  it('initializes a 40-seat event with exactly 40 available seats and viewing never deducts seats', async () => {
    const admin = await createTestAdmin();
    const user = await createTestUser(app);

    const createRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        eventCode: 'VYR-SEAT-40',
        name: 'Chamber Salon 40',
        description: 'Testing exact 40-seat initialization and read safety.',
        venue: 'Studio Courtyard',
        category: 'CONCERT',
        eventDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        ticketPrice: 0,
        totalCapacity: 40,
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.event.totalCapacity).toBe(40);
    expect(createRes.body.event.seatsAvailable).toBe(40);
    const eventId = createRes.body.event.id as string;

    // Viewing list and details repeatedly must never alter seatsAvailable
    for (let i = 0; i < 3; i++) {
      const listRes = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${user.accessToken}`);
      expect(listRes.status).toBe(200);
      expect(listRes.body.events[0].seatsAvailable).toBe(40);

      const detailRes = await request(app)
        .get(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${user.accessToken}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.event.seatsAvailable).toBe(40);
    }
  });

  it('allows booking 1, 20, 21, and 30 tickets when available, and rejects 31 or invalid quantities', async () => {
    const admin = await createTestAdmin();
    const user = await createTestUser(app);

    const createEvent = async (code: string, cap: number) => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({
          eventCode: code,
          name: `Event ${code}`,
          description: 'Quantity validation test event.',
          venue: 'Main Hall',
          category: 'CONFERENCE',
          eventDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
          ticketPrice: 0,
          totalCapacity: cap,
        });
      return res.body.event.id as string;
    };

    const evt30a = await createEvent('VYR-QTY-30A', 30);
    const evt30b = await createEvent('VYR-QTY-30B', 30);
    const evt30c = await createEvent('VYR-QTY-30C', 30);

    // 1 ticket + 20 tickets -> 21 total booked
    const b1 = await request(app)
      .post(`/api/events/${evt30a}/book`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ tickets: 1 });
    expect(b1.status).toBe(201);

    const b20 = await request(app)
      .post(`/api/events/${evt30a}/book`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ tickets: 20 });
    expect(b20.status).toBe(201);

    // 21 tickets in a single booking must succeed (previously blocked by hardcoded 20 cap)
    const b21 = await request(app)
      .post(`/api/events/${evt30b}/book`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ tickets: 21 });
    expect(b21.status).toBe(201);
    expect(b21.body.booking.ticketCount).toBe(21);

    // 31 tickets on 30-seat event must fail cleanly with 409
    const b31 = await request(app)
      .post(`/api/events/${evt30c}/book`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ tickets: 31 });
    expect(b31.status).toBe(409);

    // 30 tickets on 30-seat event must succeed
    const b30 = await request(app)
      .post(`/api/events/${evt30c}/book`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ tickets: 30 });
    expect(b30.status).toBe(201);
    expect(b30.body.booking.ticketCount).toBe(30);

    const dbEvt = await prisma.event.findUniqueOrThrow({ where: { id: evt30c } });
    expect(dbEvt.seatsAvailable).toBe(0);

    // Invalid quantities: 0, negative, decimal
    for (const bad of [0, -2, 1.5, 'two']) {
      const badRes = await request(app)
        .post(`/api/events/${evt30a}/book`)
        .set('Authorization', `Bearer ${user.accessToken}`)
        .send({ tickets: bad });
      expect(badRes.status).toBe(400);
    }
  });
});
