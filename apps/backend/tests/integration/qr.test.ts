import crypto from 'node:crypto';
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

async function createAndConfirmBooking(eventId: string, userToken: string) {
  const init = await request(app)
    .post('/api/bookings/initiate')
    .set('Authorization', `Bearer ${userToken}`)
    .send({
      eventId,
      tickets: 1,
      attendeeName: 'QR Attendee',
      attendeePhone: '+91 9876543210',
      attendeeEmail: 'attendee@example.com',
    });

  const orderId = init.body.paymentOrder.orderId as string;
  const paymentId = `pay_${Date.now()}`;
  const sig = crypto
    .createHmac('sha256', process.env.QR_SIGNING_SECRET!)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const verified = await request(app)
    .post('/api/payments/verify')
    .set('Authorization', `Bearer ${userToken}`)
    .send({
      bookingId: init.body.booking.id,
      orderId,
      paymentId,
      signature: sig,
    });
  return verified.body.booking;
}

describe('QR Ticket Generation, Mobile Verification URL & Check-In (/api/tickets)', () => {
  it('generates opaque mobile HTTPS verification URLs without PII and enforces single-use check-in', async () => {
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

    const booking = await createAndConfirmBooking(eventId, user.accessToken);
    const ticket = booking.tickets[0] as {
      id: string;
      ticketCode: string;
      qrToken: string;
      verificationUrl: string;
      qrDataUrl: string;
    };

    expect(ticket.qrToken).not.toContain('attendee@example.com');
    expect(ticket.verificationUrl).toMatch(/^http:\/\/localhost:5173\/verify-ticket\?token=/);
    expect(ticket.qrDataUrl).toMatch(/^data:image\/png;base64,/);

    // Mobile lookup endpoint works without exposing PII
    const lookupRes = await request(app).get(
      `/api/tickets/lookup?token=${encodeURIComponent(ticket.qrToken)}`,
    );
    expect(lookupRes.status).toBe(200);
    expect(lookupRes.body.ticket.status).toBe('VALID');
    expect(lookupRes.body.ticket.attendeeEmail).toBeUndefined();

    // Non-admin cannot verify/check-in tickets
    const nonAdminVerify = await request(app)
      .post('/api/tickets/verify')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ token: ticket.verificationUrl });
    expect(nonAdminVerify.status).toBe(403);

    // First admin verification using full verification URL succeeds and marks ticket USED
    const firstVerify = await request(app)
      .post('/api/tickets/verify')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ token: ticket.verificationUrl });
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

  it('rejects cancelled and expired tickets during verification', async () => {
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

    const booking = await createAndConfirmBooking(eventRes.body.event.id, user.accessToken);
    const qrToken = booking.tickets[0].qrToken as string;

    await request(app)
      .post(`/api/bookings/${booking.id}/cancel`)
      .set('Authorization', `Bearer ${user.accessToken}`);

    const verifyCancelled = await request(app)
      .post('/api/tickets/verify')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ token: qrToken });
    expect(verifyCancelled.status).toBe(409);
    expect(verifyCancelled.body.error.message).toMatch(/cancelled/i);

    // Expired ticket check
    const booking2 = await createAndConfirmBooking(eventRes.body.event.id, user.accessToken);
    await prisma.event.update({
      where: { id: eventRes.body.event.id },
      data: { eventDate: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    });
    const verifyExpired = await request(app)
      .post('/api/tickets/verify')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ token: booking2.tickets[0].qrToken });
    expect(verifyExpired.status).toBe(409);
    expect(verifyExpired.body.error.code).toBe('TICKET_EXPIRED');
  });
});
