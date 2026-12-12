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

function signTestPayment(orderId: string, paymentId: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
}

describe('Payment Integration, Attendee Details, Holds & Webhooks', () => {
  it('requires attendee validation, creates PENDING_PAYMENT hold without QR passes, and confirms after signature verification', async () => {
    const admin = await createTestAdmin();
    const user = await createTestUser(app, 'payer@example.com');

    const evtRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        eventCode: 'VYR-PAY-01',
        name: 'Paid Symphony',
        description: 'Paid concert verifying full checkout and payment verification.',
        venue: 'Opera Hall',
        category: 'CONCERT',
        eventDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
        ticketPrice: 500,
        totalCapacity: 40,
      });
    const eventId = evtRes.body.event.id as string;

    // Invalid phone number rejected
    const badPhone = await request(app)
      .post('/api/bookings/initiate')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({
        eventId,
        tickets: 2,
        attendeeName: 'Riya Deshmukh',
        attendeePhone: '123',
        attendeeEmail: 'riya@example.com',
      });
    expect(badPhone.status).toBe(400);

    // Initiate checkout -> creates PENDING_PAYMENT hold (no valid QR passes yet)
    const initRes = await request(app)
      .post('/api/bookings/initiate')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({
        eventId,
        tickets: 2,
        attendeeName: 'Riya Deshmukh',
        attendeePhone: '+91 9876543210',
        attendeeEmail: 'riya@example.com',
      });

    expect(initRes.status).toBe(201);
    expect(initRes.body.booking.status).toBe('PENDING_PAYMENT');
    expect(initRes.body.booking.tickets).toHaveLength(0);
    expect(initRes.body.paymentOrder.amountPaise).toBe(100000);

    const bookingId = initRes.body.booking.id as string;
    const orderId = initRes.body.paymentOrder.orderId as string;

    // Tampered signature must fail
    const badVerify = await request(app)
      .post('/api/payments/verify')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({
        bookingId,
        orderId,
        paymentId: 'pay_test_001',
        signature: 'deadbeef000000000000000000000000deadbeef',
      });
    expect(badVerify.status).toBe(400);

    // Valid signature confirms booking and generates 2 QR passes
    const secret = process.env.QR_SIGNING_SECRET!;
    const sig = signTestPayment(orderId, 'pay_test_001', secret);
    const verifyRes = await request(app)
      .post('/api/payments/verify')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({
        bookingId,
        orderId,
        paymentId: 'pay_test_001',
        signature: sig,
      });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.booking.status).toBe('CONFIRMED');
    expect(verifyRes.body.booking.attendeeName).toBe('Riya Deshmukh');
    expect(verifyRes.body.booking.tickets).toHaveLength(2);
    expect(verifyRes.body.booking.tickets[0].verificationUrl).toContain('/verify-ticket?token=');

    const dbEvent = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
    expect(dbEvent.seatsAvailable).toBe(38);
  });

  it('releases temporary held seats on failed, cancelled, or expired payments', async () => {
    const admin = await createTestAdmin();
    const user = await createTestUser(app, 'fails@example.com');

    const evtRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        eventCode: 'VYR-HOLD-40',
        name: 'Hold Release Concert',
        description: 'Tests seat release when payment fails or expires.',
        venue: 'Grand Studio',
        category: 'CONCERT',
        eventDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
        ticketPrice: 700,
        totalCapacity: 40,
      });
    const eventId = evtRes.body.event.id as string;

    // 1. Failed payment releases seats
    const init1 = await request(app)
      .post('/api/bookings/initiate')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({
        eventId,
        tickets: 5,
        attendeeName: 'Test User',
        attendeePhone: '+91 9988776655',
        attendeeEmail: 'fails@example.com',
      });
    expect((await prisma.event.findUniqueOrThrow({ where: { id: eventId } })).seatsAvailable).toBe(35);

    const failRes = await request(app)
      .post('/api/payments/fail')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({
        bookingId: init1.body.booking.id,
        reason: 'Card declined',
        status: 'FAILED',
      });
    expect(failRes.status).toBe(200);
    expect((await prisma.event.findUniqueOrThrow({ where: { id: eventId } })).seatsAvailable).toBe(40);

    // 2. Expired hold releases seats automatically before next query/checkout
    const init2 = await request(app)
      .post('/api/bookings/initiate')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({
        eventId,
        tickets: 4,
        attendeeName: 'Test User',
        attendeePhone: '+91 9988776655',
        attendeeEmail: 'fails@example.com',
      });
    await prisma.booking.update({
      where: { id: init2.body.booking.id },
      data: { holdExpiresAt: new Date(Date.now() - 60_000) },
    });

    const eventFetch = await request(app)
      .get(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${user.accessToken}`);
    expect(eventFetch.status).toBe(200);
    expect(eventFetch.body.event.seatsAvailable).toBe(40);
  });

  it('processes Razorpay-style webhooks idempotently and rejects invalid webhook signatures', async () => {
    const admin = await createTestAdmin();
    const user = await createTestUser(app, 'webhook@example.com');

    const evtRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        eventCode: 'VYR-WH-01',
        name: 'Webhook Jazz',
        description: 'Tests webhook idempotency.',
        venue: 'Jazz Salon',
        category: 'CONCERT',
        eventDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
        ticketPrice: 600,
        totalCapacity: 20,
      });

    const init = await request(app)
      .post('/api/bookings/initiate')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({
        eventId: evtRes.body.event.id,
        tickets: 2,
        attendeeName: 'Webhook Buyer',
        attendeePhone: '+91 9123456780',
        attendeeEmail: 'webhook@example.com',
      });
    const orderId = init.body.paymentOrder.orderId as string;

    const webhookBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_wh_001',
            order_id: orderId,
            amount: 120000,
          },
        },
      },
    });

    const badWebhook = await request(app)
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', 'bad_sig')
      .set('X-Razorpay-Event-Id', 'evt_wh_1')
      .send(webhookBody);
    expect(badWebhook.status).toBe(400);

    const whSecret = process.env.QR_SIGNING_SECRET!;
    const validWhSig = crypto.createHmac('sha256', whSecret).update(webhookBody).digest('hex');

    const ok1 = await request(app)
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', validWhSig)
      .set('X-Razorpay-Event-Id', 'evt_wh_1')
      .send(webhookBody);
    expect(ok1.status).toBe(200);

    // Duplicate webhook event ID must be ignored idempotently
    const ok2 = await request(app)
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', validWhSig)
      .set('X-Razorpay-Event-Id', 'evt_wh_1')
      .send(webhookBody);
    expect(ok2.status).toBe(200);
    expect(ok2.body.duplicate).toBe(true);
  });
});
