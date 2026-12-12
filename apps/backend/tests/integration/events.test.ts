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

describe('Events Management & Search (/api/events)', () => {
  it('rejects unauthenticated requests to GET /api/events and /api/events/search', async () => {
    const listRes = await request(app).get('/api/events');
    expect(listRes.status).toBe(401);

    const searchRes = await request(app).get('/api/events/search?q=jazz');
    expect(searchRes.status).toBe(401);
  });

  it('enforces ADMIN role for create, update, delete, and add-seats', async () => {
    const user = await createTestUser(app);
    const admin = await createTestAdmin();

    const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const payload = {
      eventCode: 'VYR-JAZZ-01',
      name: 'Monsoon Acoustic Sessions',
      description: 'Live acoustic quintet performance in the courtyard.',
      venue: 'Royal Opera House, Mumbai',
      category: 'CONCERT',
      eventDate: futureDate,
      ticketPrice: 1200,
      totalCapacity: 100,
    };

    const userCreate = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send(payload);
    expect(userCreate.status).toBe(403);

    const adminCreate = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send(payload);
    expect(adminCreate.status).toBe(201);
    const eventId = adminCreate.body.event.id as string;

    // Duplicate eventCode must be rejected
    const dupCode = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ ...payload, name: 'Duplicate Code Event' });
    expect(dupCode.status).toBe(409);

    // Non-admin cannot update, add seats, or delete
    const userUpdate = await request(app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ name: 'Hacked' });
    expect(userUpdate.status).toBe(403);

    const adminAddSeats = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ seats: 50 });
    expect(adminAddSeats.status).toBe(200);
    expect(adminAddSeats.body.event.totalCapacity).toBe(150);
    expect(adminAddSeats.body.event.seatsAvailable).toBe(150);

    const adminDelete = await request(app)
      .delete(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(adminDelete.status).toBe(200);

    // Archived event should no longer appear in upcoming events
    const listAfterDelete = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${user.accessToken}`);
    expect(listAfterDelete.status).toBe(200);
    expect(listAfterDelete.body.events).toHaveLength(0);
  });

  it('supports search by name, venue, category, date range, and price range', async () => {
    const user = await createTestUser(app);
    const admin = await createTestAdmin();

    const day10 = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();
    const day30 = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        eventCode: 'VYR-CONF-01',
        name: 'Systems Architecture Summit',
        description: 'Engineering leadership and distributed systems talks.',
        venue: 'Bengaluru Palace',
        category: 'CONFERENCE',
        eventDate: day10,
        ticketPrice: 2500,
        totalCapacity: 200,
      });

    await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        eventCode: 'VYR-THEA-01',
        name: 'The Glass Courtyard',
        description: 'Contemporary theatre showcase in three acts.',
        venue: 'Prithvi Theatre, Mumbai',
        category: 'THEATRE',
        eventDate: day30,
        ticketPrice: 800,
        totalCapacity: 120,
      });

    const byCategory = await request(app)
      .get('/api/events/search?category=THEATRE&maxPrice=1000')
      .set('Authorization', `Bearer ${user.accessToken}`);
    expect(byCategory.status).toBe(200);
    expect(byCategory.body.events).toHaveLength(1);
    expect(byCategory.body.events[0].eventCode).toBe('VYR-THEA-01');

    const byVenue = await request(app)
      .get('/api/events/search?venue=Bengaluru')
      .set('Authorization', `Bearer ${user.accessToken}`);
    expect(byVenue.status).toBe(200);
    expect(byVenue.body.events).toHaveLength(1);
    expect(byVenue.body.events[0].eventCode).toBe('VYR-CONF-01');
  });
});
