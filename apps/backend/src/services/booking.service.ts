import { prisma } from '../config/prisma.js';
import { AppError } from '../errors/AppError.js';
import { enqueueEmailNotification } from '../jobs/email.queue.js';
import { buildMobileVerificationUrl, buildSignedQrToken } from '../utils/qrCrypto.js';
import { recordAuditLog } from './audit.service.js';
import {
  generateQrDataUrl,
  initiateCheckout,
  releaseExpiredPaymentHolds,
} from './payment.service.js';

/**
 * Assignment-compatible booking endpoint:
 * - Free events confirm immediately and issue valid QR passes.
 * - Paid events initiate a temporary seat hold (PENDING_PAYMENT) and payment order;
 *   valid QR passes are only issued after backend payment verification.
 */
export async function bookEventTickets(params: {
  userId: string;
  eventId: string;
  tickets: number;
  attendeeName?: string;
  attendeePhone?: string;
  attendeeEmail?: string;
  ipAddress?: string;
}) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: params.userId } });

  const checkout = await initiateCheckout({
    userId: params.userId,
    eventId: params.eventId,
    tickets: params.tickets,
    attendeeName: params.attendeeName ?? user.name,
    attendeePhone: params.attendeePhone ?? '+91 0000000000',
    attendeeEmail: params.attendeeEmail ?? user.email,
    ipAddress: params.ipAddress,
  });

  return {
    ...checkout.booking,
    paymentOrder: checkout.paymentOrder,
  };
}

export async function getUserBookings(userId: string) {
  await releaseExpiredPaymentHolds();

  const bookings = await prisma.booking.findMany({
    where: { userId },
    orderBy: { bookedAt: 'desc' },
    include: {
      event: {
        select: {
          id: true,
          eventCode: true,
          name: true,
          venue: true,
          category: true,
          eventDate: true,
          status: true,
          imageUrl: true,
        },
      },
      payments: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: {
          id: true,
          provider: true,
          providerOrderId: true,
          providerPaymentId: true,
          amountPaise: true,
          status: true,
          paidAt: true,
        },
      },
      tickets: {
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          ticketCode: true,
          status: true,
          checkedInAt: true,
        },
      },
    },
  });

  return bookings.map((b) => ({
    id: b.id,
    bookingReference: b.bookingReference,
    eventId: b.eventId,
    attendeeName: b.attendeeName,
    attendeePhone: b.attendeePhone,
    attendeeEmail: b.attendeeEmail,
    ticketCount: b.ticketCount,
    unitPricePaise: b.unitPricePaise,
    totalPricePaise: b.totalPricePaise,
    status: b.status,
    holdExpiresAt: b.holdExpiresAt?.toISOString() ?? null,
    bookedAt: b.bookedAt.toISOString(),
    cancelledAt: b.cancelledAt?.toISOString() ?? null,
    canCancel:
      (b.status === 'CONFIRMED' || b.status === 'PENDING_PAYMENT') &&
      b.event.eventDate.getTime() > Date.now(),
    latestPayment: b.payments[0]
      ? {
          ...b.payments[0],
          paidAt: b.payments[0].paidAt?.toISOString() ?? null,
        }
      : null,
    event: {
      ...b.event,
      eventDate: b.event.eventDate.toISOString(),
    },
    tickets: b.tickets.map((t) => {
      const qrToken =
        b.status === 'CONFIRMED' && t.status === 'VALID'
          ? buildSignedQrToken(t.id, b.eventId, b.id)
          : undefined;
      return {
        ...t,
        qrToken,
        verificationUrl: qrToken ? buildMobileVerificationUrl(qrToken) : undefined,
        checkedInAt: t.checkedInAt?.toISOString() ?? null,
      };
    }),
  }));
}

export async function getUserBookingById(userId: string, bookingId: string) {
  await releaseExpiredPaymentHolds();

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      event: {
        include: {
          organizer: { select: { id: true, name: true, slug: true } },
        },
      },
      payments: {
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
      tickets: { orderBy: { createdAt: 'asc' } },
    },
  });

  if (!booking) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
  }
  if (booking.userId !== userId) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have access to this booking');
  }

  const ticketsWithQr = await Promise.all(
    booking.tickets.map(async (t) => {
      const qrToken =
        booking.status === 'CONFIRMED' && t.status !== 'CANCELLED'
          ? buildSignedQrToken(t.id, booking.eventId, booking.id)
          : undefined;
      const verificationUrl = qrToken ? buildMobileVerificationUrl(qrToken) : undefined;
      return {
        id: t.id,
        ticketCode: t.ticketCode,
        status: t.status,
        checkedInAt: t.checkedInAt?.toISOString() ?? null,
        ...(qrToken && verificationUrl
          ? {
              qrToken,
              verificationUrl,
              qrDataUrl: await generateQrDataUrl(verificationUrl),
            }
          : {}),
      };
    }),
  );

  const latestPayment = booking.payments[0];

  return {
    id: booking.id,
    bookingReference: booking.bookingReference,
    eventId: booking.eventId,
    attendeeName: booking.attendeeName,
    attendeePhone: booking.attendeePhone,
    attendeeEmail: booking.attendeeEmail,
    ticketCount: booking.ticketCount,
    unitPricePaise: booking.unitPricePaise,
    totalPricePaise: booking.totalPricePaise,
    status: booking.status,
    holdExpiresAt: booking.holdExpiresAt?.toISOString() ?? null,
    bookedAt: booking.bookedAt.toISOString(),
    cancelledAt: booking.cancelledAt?.toISOString() ?? null,
    canCancel:
      (booking.status === 'CONFIRMED' || booking.status === 'PENDING_PAYMENT') &&
      booking.event.eventDate.getTime() > Date.now(),
    latestPayment: latestPayment
      ? {
          id: latestPayment.id,
          provider: latestPayment.provider,
          providerOrderId: latestPayment.providerOrderId,
          providerPaymentId: latestPayment.providerPaymentId,
          amountPaise: latestPayment.amountPaise,
          status: latestPayment.status,
          paidAt: latestPayment.paidAt?.toISOString() ?? null,
        }
      : null,
    event: {
      id: booking.event.id,
      eventCode: booking.event.eventCode,
      name: booking.event.name,
      venue: booking.event.venue,
      category: booking.event.category,
      eventDate: booking.event.eventDate.toISOString(),
      status: booking.event.status,
      imageUrl: booking.event.imageUrl,
      organizer: booking.event.organizer,
    },
    tickets: ticketsWithQr,
  };
}

export async function cancelBooking(params: {
  userId: string;
  bookingId: string;
  ipAddress?: string;
}) {
  const { userId, bookingId, ipAddress } = params;

  const cancelled = await prisma.$transaction(async (tx) => {
    const bookingRows = await tx.$queryRaw<
      Array<{
        id: string;
        booking_reference: string;
        user_id: string;
        event_id: string;
        ticket_count: number;
        total_price_paise: number;
        status: string;
      }>
    >`SELECT id, booking_reference, user_id, event_id, ticket_count, total_price_paise, status FROM bookings WHERE id = ${bookingId}::uuid FOR UPDATE`;

    const booking = bookingRows[0];
    if (!booking) {
      throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    }

    if (booking.user_id !== userId) {
      throw new AppError(403, 'FORBIDDEN', 'You can only cancel your own bookings');
    }

    if (booking.status === 'CANCELLED') {
      throw new AppError(409, 'ALREADY_CANCELLED', 'Booking has already been cancelled');
    }

    if (booking.status !== 'CONFIRMED' && booking.status !== 'PENDING_PAYMENT') {
      throw new AppError(
        409,
        'BOOKING_NOT_CANCELLABLE',
        `Cannot cancel a booking in ${booking.status} state`,
      );
    }

    const eventRows = await tx.$queryRaw<
      Array<{ id: string; name: string; event_date: Date }>
    >`SELECT id, name, event_date FROM events WHERE id = ${booking.event_id}::uuid FOR UPDATE`;

    const event = eventRows[0];
    if (!event) {
      throw new AppError(404, 'EVENT_NOT_FOUND', 'Associated event not found');
    }

    if (event.event_date.getTime() <= Date.now()) {
      throw new AppError(
        400,
        'EVENT_ALREADY_STARTED',
        'Cannot cancel a booking after the event has started',
      );
    }

    const updatedBooking = await tx.booking.update({
      where: { id: bookingId },
      data: {
        status: 'CANCELLED',
        holdExpiresAt: null,
        cancelledAt: new Date(),
      },
    });

    await tx.ticketInstance.updateMany({
      where: { bookingId },
      data: { status: 'CANCELLED' },
    });

    if (booking.status === 'PENDING_PAYMENT') {
      await tx.payment.updateMany({
        where: { bookingId, status: 'PENDING' },
        data: { status: 'CANCELLED', failureReason: 'Cancelled by user' },
      });
    }

    await tx.$executeRaw`
      UPDATE events
      SET seats_available = LEAST(total_capacity, seats_available + ${booking.ticket_count}), updated_at = NOW()
      WHERE id = ${booking.event_id}::uuid
    `;

    const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
    return { updatedBooking, event, user };
  });

  await recordAuditLog({
    actorUserId: userId,
    action: 'BOOKING_CANCELLED',
    entityType: 'BOOKING',
    entityId: bookingId,
    metadata: { restoredSeats: cancelled.updatedBooking.ticketCount },
    ipAddress,
  });

  await enqueueEmailNotification({
    userId,
    bookingId,
    type: 'BOOKING_CANCELLED',
    idempotencyKey: `booking-cancelled:${bookingId}`,
    payload: {
      to: cancelled.user.email,
      subject: `VYORA Booking Cancelled — ${cancelled.event.name} (${cancelled.updatedBooking.bookingReference})`,
      text: `Your booking ${cancelled.updatedBooking.bookingReference} for ${cancelled.event.name} (${cancelled.updatedBooking.ticketCount} ticket(s)) has been cancelled.`,
      html: `<h2>Booking Cancelled</h2><p>Your booking <strong>${cancelled.updatedBooking.bookingReference}</strong> for <strong>${cancelled.event.name}</strong> has been cancelled and seats have been released.</p>`,
    },
  });

  return {
    id: cancelled.updatedBooking.id,
    bookingReference: cancelled.updatedBooking.bookingReference,
    status: cancelled.updatedBooking.status,
    cancelledAt: cancelled.updatedBooking.cancelledAt?.toISOString() ?? null,
    restoredSeats: cancelled.updatedBooking.ticketCount,
  };
}
