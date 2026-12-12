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

describe('QR Ticket Generation & Protected Verification (/api/tickets)', () => {
  it('generates unique opaque QR tokens without PII and enforces single-use check-in', async () => {
    const admin = await createTestAdmin();
    const user = await createTestUser(app, 'attendee@example.com');

    const eventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        eventCode: 'VYR-QR-01',
        name: 'Architectural Film Screening',
        description: 'Curated documentary followed by Q&A.',
        venue: 'Alliance Francaise',
        category: 'OTHER',
        eventDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
        ticketPrice: 400,
        totalCapacity: 30,
      });
    const eventId = eventRes.body.event.id as string;

    const bookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ tickets: 1 });
    expect(bookRes.status).toBe(201);

    const ticket = bookRes.body.booking.tickets[0] as {
      id: string;
      ticketCode: string;
      qrToken: string;
      qrDataUrl: string;
    };

    expect(ticket.qrToken).not.toContain('attendee@example.com');
    expect(ticket.qrDataUrl).toMatch(/^data:image\/png;base64,/);

    // Non-admin cannot verify/check-in tickets
    const nonAdminVerify = await request(app)
      .post('/api/tickets/verify')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ token: ticket.qrToken });
    expect(nonAdminVerify.status).toBe(403);

    // First admin verification succeeds and marks ticket USED
    const firstVerify = await request(app)
      .post('/api/tickets/verify')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ token: ticket.qrToken });
    expect(firstVerify.status).toBe(200);
    expect(firstVerify.body.status).toBe('CHECKED_IN');

    // Second verification of the same QR must be rejected (replay protection)
    const replayVerify = await request(app)
      .post('/api/tickets/verify')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ token: ticket.qrToken });
    expect(replayVerify.status).toBe(409);

    // Invalid QR token must be rejected
    const fakeVerify = await request(app)
      .post('/api/tickets/verify')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ token: 'invalid.qr.token.payload' });
    expect(fakeVerify.status).toBe(400);
  });

  it('rejects cancelled ticket QR codes during verification', async () => {
    const admin = await createTestAdmin();
    const user = await createTestUser(app, 'cancelqr@example.com');

    const eventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        eventCode: 'VYR-QR-02',
        name: 'Twilight Design Salon',
        description: 'Evening talk series.',
        venue: 'Studio Courtyard',
        category: 'CONFERENCE',
        eventDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
        ticketPrice: 600,
        totalCapacity: 20,
      });

    const bookRes = await request(app)
      .post(`/api/events/${eventRes.body.event.id}/book`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ tickets: 1 });
    const bookingId = bookRes.body.booking.id as string;
    const qrToken = bookRes.body.booking.tickets[0].qrToken as string;

    await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${user.accessToken}`);

    const verifyCancelled = await request(app)
      .post('/api/tickets/verify')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ token: qrToken });
    expect(verifyCancelled.status).toBe(409);
    expect(verifyCancelled.body.error.message).toMatch(/cancelled/i);
  });
});
