import crypto from 'node:crypto';
import type { Prisma } from '@prisma/client';
import QRCode from 'qrcode';
import { getEnv } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../errors/AppError.js';
import { enqueueEmailNotification } from '../jobs/email.queue.js';
import { buildMobileVerificationUrl, buildSignedQrToken } from '../utils/qrCrypto.js';
import { hashOpaqueToken } from '../utils/tokens.js';
import { recordAuditLog } from './audit.service.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomCodeSegment(length: number): string {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[(bytes[i] ?? 0) % CODE_ALPHABET.length];
  }
  return out;
}

function generateBookingReference(): string {
  return `VYR-BKG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export async function generateQrDataUrl(qrContent: string): Promise<string> {
  return QRCode.toDataURL(qrContent, {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 240,
    color: {
      dark: '#193B32',
      light: '#F4F0E7',
    },
  });
}

/**
 * Releases seats from any expired PENDING_PAYMENT holds atomically.
 * Safe to invoke before seat checks, event reads, or on a periodic timer.
 */
export async function releaseExpiredPaymentHolds(
  txOrPrisma: Prisma.TransactionClient | typeof prisma = prisma,
  eventId?: string,
): Promise<number> {
  const run = async (tx: Prisma.TransactionClient): Promise<number> => {
    const expired = eventId
      ? await tx.$queryRaw<Array<{ id: string; event_id: string; ticket_count: number }>>`
          SELECT id, event_id, ticket_count
          FROM bookings
          WHERE status = 'PENDING_PAYMENT'::"BookingStatus"
            AND hold_expires_at IS NOT NULL
            AND hold_expires_at <= NOW()
            AND event_id = ${eventId}::uuid
          FOR UPDATE SKIP LOCKED
        `
      : await tx.$queryRaw<Array<{ id: string; event_id: string; ticket_count: number }>>`
          SELECT id, event_id, ticket_count
          FROM bookings
          WHERE status = 'PENDING_PAYMENT'::"BookingStatus"
            AND hold_expires_at IS NOT NULL
            AND hold_expires_at <= NOW()
          FOR UPDATE SKIP LOCKED
        `;

    if (expired.length === 0) {
      return 0;
    }

    for (const row of expired) {
      await tx.booking.update({
        where: { id: row.id },
        data: { status: 'EXPIRED' },
      });
      await tx.payment.updateMany({
        where: { bookingId: row.id, status: 'PENDING' },
        data: { status: 'EXPIRED', failureReason: 'Seat hold expired before payment verification' },
      });
      await tx.$executeRaw`
        UPDATE events
        SET seats_available = LEAST(total_capacity, seats_available + ${row.ticket_count}), updated_at = NOW()
        WHERE id = ${row.event_id}::uuid
      `;
    }

    return expired.length;
  };

  if ('$transaction' in txOrPrisma && typeof txOrPrisma.$transaction === 'function') {
    return txOrPrisma.$transaction(run);
  }
  return run(txOrPrisma as Prisma.TransactionClient);
}

async function createRazorpayOrder(params: {
  amountPaise: number;
  receipt: string;
}): Promise<{ orderId: string; provider: 'RAZORPAY' | 'TEST_MODE'; keyId: string | null }> {
  const env = getEnv();
  if (env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET) {
    const auth = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64');
    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: params.amountPaise,
        currency: 'INR',
        receipt: params.receipt,
      }),
    });
    if (!res.ok) {
      throw new AppError(502, 'PAYMENT_GATEWAY_ERROR', 'Unable to initialize Razorpay order right now');
    }
    const data = (await res.json()) as { id: string };
    return {
      orderId: data.id,
      provider: 'RAZORPAY',
      keyId: env.RAZORPAY_KEY_ID,
    };
  }

  return {
    orderId: `order_test_${crypto.randomBytes(8).toString('hex')}`,
    provider: 'TEST_MODE',
    keyId: null,
  };
}

function getSignatureSecretForProvider(provider: string): string {
  const env = getEnv();
  if (provider === 'RAZORPAY' && env.RAZORPAY_KEY_SECRET) {
    return env.RAZORPAY_KEY_SECRET;
  }
  return env.QR_SIGNING_SECRET;
}

export function verifyOrderSignature(params: {
  provider: string;
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const secret = getSignatureSecretForProvider(params.provider);
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest('hex');

  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(params.signature, 'hex');
  if (a.length !== b.length || a.length === 0) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

async function issueTicketsForConfirmedBooking(
  tx: Prisma.TransactionClient,
  bookingId: string,
  eventId: string,
  ticketCount: number,
) {
  const created: Array<{
    id: string;
    ticketCode: string;
    status: string;
    qrToken: string;
    verificationUrl: string;
    qrDataUrl: string;
  }> = [];

  for (let i = 0; i < ticketCount; i++) {
    const ticketId = crypto.randomUUID();
    const rawToken = buildSignedQrToken(ticketId, eventId, bookingId);
    const tokenHash = hashOpaqueToken(rawToken);
    const ticketCode = `VYR-${randomCodeSegment(4)}-${randomCodeSegment(4)}`;
    const verificationUrl = buildMobileVerificationUrl(rawToken);

    const instance = await tx.ticketInstance.create({
      data: {
        id: ticketId,
        bookingId,
        eventId,
        ticketCode,
        qrTokenHash: tokenHash,
        status: 'VALID',
      },
    });
    created.push({
      id: instance.id,
      ticketCode: instance.ticketCode,
      status: instance.status,
      qrToken: rawToken,
      verificationUrl,
      qrDataUrl: await generateQrDataUrl(verificationUrl),
    });
  }

  return created;
}

export async function initiateCheckout(params: {
  userId: string;
  eventId: string;
  tickets: number;
  attendeeName: string;
  attendeePhone: string;
  attendeeEmail: string;
  ipAddress?: string;
}) {
  const env = getEnv();
  if (env.MAX_TICKETS_PER_BOOKING && params.tickets > env.MAX_TICKETS_PER_BOOKING) {
    throw new AppError(
      400,
      'QUANTITY_LIMIT_EXCEEDED',
      `Maximum ${env.MAX_TICKETS_PER_BOOKING} tickets allowed per booking`,
    );
  }

  const txResult = await prisma.$transaction(async (tx) => {
    await releaseExpiredPaymentHolds(tx, params.eventId);

    const lockedEvents = await tx.$queryRaw<
      Array<{
        id: string;
        name: string;
        event_code: string;
        venue: string;
        event_date: Date;
        ticket_price_paise: number;
        seats_available: number;
        status: string;
        deleted_at: Date | null;
      }>
    >`SELECT id, name, event_code, venue, event_date, ticket_price_paise, seats_available, status, deleted_at FROM events WHERE id = ${params.eventId}::uuid FOR UPDATE`;

    const event = lockedEvents[0];
    if (!event || event.status !== 'ACTIVE' || event.deleted_at !== null) {
      throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found or no longer available');
    }

    if (event.event_date.getTime() <= Date.now()) {
      throw new AppError(400, 'PAST_EVENT', 'Cannot book tickets for an event that has already started');
    }

    if (event.seats_available < params.tickets) {
      throw new AppError(
        409,
        'INSUFFICIENT_SEATS',
        event.seats_available === 0
          ? 'This event is sold out'
          : `Only ${event.seats_available} seat(s) remaining`,
      );
    }

    const updatedRows = await tx.$executeRaw`
      UPDATE events
      SET seats_available = seats_available - ${params.tickets}, updated_at = NOW()
      WHERE id = ${params.eventId}::uuid AND seats_available >= ${params.tickets}
    `;
    if (updatedRows !== 1) {
      throw new AppError(409, 'INSUFFICIENT_SEATS', 'Not enough seats available');
    }

    const unitPricePaise = event.ticket_price_paise;
    const totalPricePaise = unitPricePaise * params.tickets;
    const isFree = totalPricePaise === 0;
    const bookingReference = generateBookingReference();
    const holdExpiresAt = isFree
      ? null
      : new Date(Date.now() + env.PAYMENT_HOLD_MINUTES * 60 * 1000);

    const booking = await tx.booking.create({
      data: {
        bookingReference,
        userId: params.userId,
        eventId: params.eventId,
        attendeeName: params.attendeeName.trim(),
        attendeePhone: params.attendeePhone.trim(),
        attendeeEmail: params.attendeeEmail.trim().toLowerCase(),
        ticketCount: params.tickets,
        unitPricePaise,
        totalPricePaise,
        status: isFree ? 'CONFIRMED' : 'PENDING_PAYMENT',
        holdExpiresAt,
      },
    });

    if (isFree) {
      await tx.payment.create({
        data: {
          bookingId: booking.id,
          userId: params.userId,
          provider: 'FREE',
          providerOrderId: `free_${booking.id}`,
          providerPaymentId: `free_pay_${booking.id}`,
          amountPaise: 0,
          currency: 'INR',
          status: 'SUCCESSFUL',
          idempotencyKey: `pay:${booking.id}`,
          paidAt: new Date(),
        },
      });
      const tickets = await issueTicketsForConfirmedBooking(
        tx,
        booking.id,
        event.id,
        params.tickets,
      );
      return { booking, event, isFree: true as const, tickets, paymentOrder: null };
    }

    return { booking, event, isFree: false as const, tickets: [] as never[], paymentOrder: null };
  });

  if (txResult.isFree) {
    await recordAuditLog({
      actorUserId: params.userId,
      action: 'BOOKING_CREATED',
      entityType: 'BOOKING',
      entityId: txResult.booking.id,
      metadata: { eventId: params.eventId, ticketCount: params.tickets, totalPricePaise: 0 },
      ipAddress: params.ipAddress,
    });

    await enqueueEmailNotification({
      userId: params.userId,
      bookingId: txResult.booking.id,
      type: 'BOOKING_CONFIRMED',
      idempotencyKey: `booking-confirmed:${txResult.booking.id}`,
      payload: {
        to: txResult.booking.attendeeEmail,
        subject: `VYORA Booking Confirmed — ${txResult.event.name} (${txResult.booking.bookingReference})`,
        text: `Booking Reference: ${txResult.booking.bookingReference}\nAttendee: ${txResult.booking.attendeeName}\nTickets: ${params.tickets}\nTotal: Free`,
        html: `<h2>Booking Confirmed</h2><p><strong>Reference:</strong> ${txResult.booking.bookingReference}</p><p><strong>Attendee:</strong> ${txResult.booking.attendeeName}</p><p><strong>Event:</strong> ${txResult.event.name}</p>`,
      },
    });

    return {
      booking: {
        id: txResult.booking.id,
        bookingReference: txResult.booking.bookingReference,
        eventId: txResult.booking.eventId,
        attendeeName: txResult.booking.attendeeName,
        attendeePhone: txResult.booking.attendeePhone,
        attendeeEmail: txResult.booking.attendeeEmail,
        ticketCount: txResult.booking.ticketCount,
        unitPricePaise: txResult.booking.unitPricePaise,
        totalPricePaise: txResult.booking.totalPricePaise,
        status: txResult.booking.status,
        bookedAt: txResult.booking.bookedAt.toISOString(),
        holdExpiresAt: null,
        event: {
          id: txResult.event.id,
          eventCode: txResult.event.event_code,
          name: txResult.event.name,
          venue: txResult.event.venue,
          eventDate: txResult.event.event_date.toISOString(),
        },
        tickets: txResult.tickets,
      },
      paymentOrder: null,
    };
  }

  // Create Razorpay or Test-Mode payment order outside the DB lock; roll back hold if gateway call fails
  let order: { orderId: string; provider: 'RAZORPAY' | 'TEST_MODE'; keyId: string | null };
  try {
    order = await createRazorpayOrder({
      amountPaise: txResult.booking.totalPricePaise,
      receipt: txResult.booking.bookingReference,
    });
  } catch (err) {
    await failOrCancelPayment({
      userId: params.userId,
      bookingId: txResult.booking.id,
      status: 'FAILED',
      reason: 'Payment gateway order creation failed',
      ipAddress: params.ipAddress,
    });
    throw err;
  }

  await prisma.payment.create({
    data: {
      bookingId: txResult.booking.id,
      userId: params.userId,
      provider: order.provider,
      providerOrderId: order.orderId,
      amountPaise: txResult.booking.totalPricePaise,
      currency: 'INR',
      status: 'PENDING',
      idempotencyKey: `pay:${txResult.booking.id}`,
    },
  });

  return {
    booking: {
      id: txResult.booking.id,
      bookingReference: txResult.booking.bookingReference,
      eventId: txResult.booking.eventId,
      attendeeName: txResult.booking.attendeeName,
      attendeePhone: txResult.booking.attendeePhone,
      attendeeEmail: txResult.booking.attendeeEmail,
      ticketCount: txResult.booking.ticketCount,
      unitPricePaise: txResult.booking.unitPricePaise,
      totalPricePaise: txResult.booking.totalPricePaise,
      status: txResult.booking.status,
      bookedAt: txResult.booking.bookedAt.toISOString(),
      holdExpiresAt: txResult.booking.holdExpiresAt?.toISOString() ?? null,
      event: {
        id: txResult.event.id,
        eventCode: txResult.event.event_code,
        name: txResult.event.name,
        venue: txResult.event.venue,
        eventDate: txResult.event.event_date.toISOString(),
      },
      tickets: [],
    },
    paymentOrder: {
      orderId: order.orderId,
      provider: order.provider,
      keyId: order.keyId,
      amountPaise: txResult.booking.totalPricePaise,
      currency: 'INR',
      holdExpiresAt: txResult.booking.holdExpiresAt?.toISOString() ?? null,
    },
  };
}

export async function verifyPayment(params: {
  userId: string;
  bookingId: string;
  orderId: string;
  paymentId: string;
  signature: string;
  ipAddress?: string;
}) {
  const result = await prisma.$transaction(async (tx) => {
    await releaseExpiredPaymentHolds(tx);

    const rows = await tx.$queryRaw<
      Array<{
        id: string;
        booking_reference: string;
        user_id: string;
        event_id: string;
        attendee_name: string;
        attendee_phone: string;
        attendee_email: string;
        ticket_count: number;
        unit_price_paise: number;
        total_price_paise: number;
        status: string;
        hold_expires_at: Date | null;
        booked_at: Date;
      }>
    >`SELECT id, booking_reference, user_id, event_id, attendee_name, attendee_phone, attendee_email, ticket_count, unit_price_paise, total_price_paise, status, hold_expires_at, booked_at FROM bookings WHERE id = ${params.bookingId}::uuid FOR UPDATE`;

    const booking = rows[0];
    if (!booking) {
      throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    }
    if (booking.user_id !== params.userId) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to verify this booking');
    }

    const payment = await tx.payment.findUnique({
      where: { providerOrderId: params.orderId },
    });
    if (!payment || payment.bookingId !== booking.id) {
      throw new AppError(404, 'PAYMENT_ORDER_NOT_FOUND', 'Payment order does not match booking');
    }

    if (booking.status === 'CONFIRMED' && payment.status === 'SUCCESSFUL') {
      const existingTickets = await tx.ticketInstance.findMany({
        where: { bookingId: booking.id },
        orderBy: { createdAt: 'asc' },
      });
      const event = await tx.event.findUniqueOrThrow({ where: { id: booking.event_id } });
      return {
        alreadyConfirmed: true,
        booking,
        event,
        tickets: await Promise.all(
          existingTickets.map(async (t) => {
            const rawToken = buildSignedQrToken(t.id, booking.event_id, booking.id);
            const verificationUrl = buildMobileVerificationUrl(rawToken);
            return {
              id: t.id,
              ticketCode: t.ticketCode,
              status: t.status,
              qrToken: rawToken,
              verificationUrl,
              qrDataUrl: await generateQrDataUrl(verificationUrl),
            };
          }),
        ),
      };
    }

    if (booking.status !== 'PENDING_PAYMENT') {
      throw new AppError(
        409,
        'BOOKING_NOT_PAYABLE',
        `Reservation cannot be verified in ${booking.status} state`,
      );
    }

    const validSignature = verifyOrderSignature({
      provider: payment.provider,
      orderId: params.orderId,
      paymentId: params.paymentId,
      signature: params.signature,
    });
    if (!validSignature) {
      throw new AppError(400, 'INVALID_PAYMENT_SIGNATURE', 'Payment signature verification failed');
    }

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        providerPaymentId: params.paymentId,
        providerSignature: params.signature,
        status: 'SUCCESSFUL',
        paidAt: new Date(),
      },
    });

    await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: 'CONFIRMED',
        holdExpiresAt: null,
      },
    });

    const tickets = await issueTicketsForConfirmedBooking(
      tx,
      booking.id,
      booking.event_id,
      booking.ticket_count,
    );
    const event = await tx.event.findUniqueOrThrow({ where: { id: booking.event_id } });

    return { alreadyConfirmed: false, booking, event, tickets };
  });

  if (!result.alreadyConfirmed) {
    await recordAuditLog({
      actorUserId: params.userId,
      action: 'PAYMENT_VERIFIED_BOOKING_CONFIRMED',
      entityType: 'BOOKING',
      entityId: result.booking.id,
      metadata: {
        orderId: params.orderId,
        paymentId: params.paymentId,
        amountPaise: result.booking.total_price_paise,
      },
      ipAddress: params.ipAddress,
    });

    await enqueueEmailNotification({
      userId: params.userId,
      bookingId: result.booking.id,
      type: 'PAYMENT_SUCCESS',
      idempotencyKey: `payment-success:${result.booking.id}`,
      payload: {
        to: result.booking.attendee_email,
        subject: `VYORA Payment Receipt & Tickets — ${result.event.name} (${result.booking.booking_reference})`,
        text: `Payment confirmed for ${result.booking.attendee_name}.\nBooking Ref: ${result.booking.booking_reference}\nPayment ID: ${params.paymentId}\nAmount: INR ${(result.booking.total_price_paise / 100).toFixed(2)}`,
        html: `<h2>Payment Confirmed</h2><p><strong>Attendee:</strong> ${result.booking.attendee_name}</p><p><strong>Reference:</strong> ${result.booking.booking_reference}</p><p><strong>Amount Paid:</strong> INR ${(result.booking.total_price_paise / 100).toFixed(2)}</p>`,
      },
    });
  }

  return {
    booking: {
      id: result.booking.id,
      bookingReference: result.booking.booking_reference,
      eventId: result.booking.event_id,
      attendeeName: result.booking.attendee_name,
      attendeePhone: result.booking.attendee_phone,
      attendeeEmail: result.booking.attendee_email,
      ticketCount: result.booking.ticket_count,
      unitPricePaise: result.booking.unit_price_paise,
      totalPricePaise: result.booking.total_price_paise,
      status: 'CONFIRMED',
      bookedAt: result.booking.booked_at.toISOString(),
      event: {
        id: result.event.id,
        eventCode: result.event.eventCode,
        name: result.event.name,
        venue: result.event.venue,
        eventDate: result.event.eventDate.toISOString(),
      },
      tickets: result.tickets,
    },
  };
}

export async function failOrCancelPayment(params: {
  userId: string;
  bookingId: string;
  status: 'FAILED' | 'CANCELLED';
  reason?: string;
  ipAddress?: string;
}) {
  const outcome = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      Array<{
        id: string;
        booking_reference: string;
        user_id: string;
        event_id: string;
        attendee_email: string;
        ticket_count: number;
        status: string;
      }>
    >`SELECT id, booking_reference, user_id, event_id, attendee_email, ticket_count, status FROM bookings WHERE id = ${params.bookingId}::uuid FOR UPDATE`;

    const booking = rows[0];
    if (!booking) {
      throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    }
    if (booking.user_id !== params.userId) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have access to this booking');
    }
    if (booking.status !== 'PENDING_PAYMENT') {
      return { booking, released: false };
    }

    await tx.booking.update({
      where: { id: booking.id },
      data: { status: params.status, holdExpiresAt: null },
    });

    await tx.payment.updateMany({
      where: { bookingId: booking.id, status: 'PENDING' },
      data: {
        status: params.status,
        failureReason: params.reason ?? `Payment ${params.status.toLowerCase()} by user`,
      },
    });

    await tx.$executeRaw`
      UPDATE events
      SET seats_available = LEAST(total_capacity, seats_available + ${booking.ticket_count}), updated_at = NOW()
      WHERE id = ${booking.event_id}::uuid
    `;

    return { booking, released: true };
  });

  if (outcome.released && params.status === 'FAILED') {
    await enqueueEmailNotification({
      userId: params.userId,
      bookingId: params.bookingId,
      type: 'PAYMENT_FAILED',
      idempotencyKey: `payment-failed:${params.bookingId}`,
      payload: {
        to: outcome.booking.attendee_email,
        subject: `VYORA Payment Unsuccessful — ${outcome.booking.booking_reference}`,
        text: `Your payment for booking ${outcome.booking.booking_reference} did not complete (${params.reason ?? 'declined'}). Held seats have been released.`,
        html: `<p>Your payment for booking <strong>${outcome.booking.booking_reference}</strong> did not complete. Held seats have been released.</p>`,
      },
    });
  }

  await recordAuditLog({
    actorUserId: params.userId,
    action: params.status === 'FAILED' ? 'PAYMENT_FAILED' : 'PAYMENT_CANCELLED',
    entityType: 'BOOKING',
    entityId: params.bookingId,
    metadata: { reason: params.reason },
    ipAddress: params.ipAddress,
  });

  return {
    bookingId: params.bookingId,
    status: params.status,
    seatsReleased: outcome.released ? outcome.booking.ticket_count : 0,
  };
}

export async function processRazorpayWebhook(params: {
  rawBody: string;
  signature: string | undefined;
  webhookEventId: string | undefined;
}) {
  const env = getEnv();
  const secret = env.RAZORPAY_WEBHOOK_SECRET || env.RAZORPAY_KEY_SECRET || env.QR_SIGNING_SECRET;

  if (!params.signature) {
    throw new AppError(400, 'INVALID_WEBHOOK_SIGNATURE', 'Missing webhook signature');
  }

  const expected = crypto.createHmac('sha256', secret).update(params.rawBody).digest('hex');
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(params.signature, 'hex');
  if (a.length !== b.length || a.length === 0 || !crypto.timingSafeEqual(a, b)) {
    throw new AppError(400, 'INVALID_WEBHOOK_SIGNATURE', 'Webhook signature verification failed');
  }

  if (params.webhookEventId) {
    const existing = await prisma.payment.findUnique({
      where: { webhookEventId: params.webhookEventId },
    });
    if (existing) {
      return { processed: true, duplicate: true };
    }
  }

  const payload = JSON.parse(params.rawBody) as {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          amount?: number;
          error_description?: string;
        };
      };
    };
  };

  const entity = payload.payload?.payment?.entity;
  const orderId = entity?.order_id;
  if (!orderId) {
    return { processed: true, duplicate: false };
  }

  const payment = await prisma.payment.findUnique({ where: { providerOrderId: orderId } });
  if (!payment) {
    return { processed: true, duplicate: false };
  }

  if (payload.event === 'payment.captured' && entity?.id) {
    await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({ where: { id: payment.bookingId } });
      if (!booking || booking.status !== 'PENDING_PAYMENT') {
        return;
      }
      if (entity.amount !== undefined && entity.amount !== payment.amountPaise) {
        return;
      }
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: 'SUCCESSFUL',
          providerPaymentId: entity.id,
          webhookEventId: params.webhookEventId ?? null,
          paidAt: new Date(),
        },
      });
      await tx.booking.update({
        where: { id: booking.id },
        data: { status: 'CONFIRMED', holdExpiresAt: null },
      });
      await issueTicketsForConfirmedBooking(tx, booking.id, booking.eventId, booking.ticketCount);
    });
  } else if (payload.event === 'payment.failed') {
    await failOrCancelPayment({
      userId: payment.userId,
      bookingId: payment.bookingId,
      status: 'FAILED',
      reason: entity?.error_description ?? 'Webhook reported payment failure',
    });
    if (params.webhookEventId) {
      await prisma.payment.update({
        where: { id: payment.id },
        data: { webhookEventId: params.webhookEventId },
      });
    }
  }

  return { processed: true, duplicate: false };
}

export async function getUserPayments(userId: string) {
  return prisma.payment.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    include: {
      booking: {
        select: {
          bookingReference: true,
          status: true,
          event: { select: { eventCode: true, name: true } },
        },
      },
    },
  });
}

export async function authorizeTestModePayment(params: {
  userId: string;
  bookingId: string;
  orderId: string;
  outcome: 'SUCCESS' | 'FAILED' | 'CANCELLED';
  ipAddress?: string;
}) {
  const env = getEnv();
  if (env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET) {
    throw new AppError(
      403,
      'TEST_SIMULATION_DISABLED',
      'Test simulation is disabled when live/test Razorpay credentials are configured',
    );
  }

  const payment = await prisma.payment.findUnique({ where: { providerOrderId: params.orderId } });
  if (!payment || payment.bookingId !== params.bookingId || payment.userId !== params.userId) {
    throw new AppError(404, 'PAYMENT_ORDER_NOT_FOUND', 'Payment order not found');
  }
  if (payment.provider !== 'TEST_MODE') {
    throw new AppError(403, 'TEST_SIMULATION_DISABLED', 'Order is not in TEST_MODE');
  }

  if (params.outcome !== 'SUCCESS') {
    return failOrCancelPayment({
      userId: params.userId,
      bookingId: params.bookingId,
      status: params.outcome,
      reason:
        params.outcome === 'FAILED'
          ? 'Simulated test payment declined'
          : 'Simulated test checkout cancelled',
      ipAddress: params.ipAddress,
    });
  }

  const paymentId = `pay_test_${crypto.randomBytes(8).toString('hex')}`;
  const signature = crypto
    .createHmac('sha256', env.QR_SIGNING_SECRET)
    .update(`${params.orderId}|${paymentId}`)
    .digest('hex');

  return verifyPayment({
    userId: params.userId,
    bookingId: params.bookingId,
    orderId: params.orderId,
    paymentId,
    signature,
    ipAddress: params.ipAddress,
  });
}
