import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { prisma } from '../config/prisma.js';
import { AppError } from '../errors/AppError.js';
import { enqueueEmailNotification } from '../jobs/email.queue.js';
import { buildSignedQrToken } from '../utils/qrCrypto.js';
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

export async function generateQrDataUrl(qrToken: string): Promise<string> {
  return QRCode.toDataURL(qrToken, {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 240,
    color: {
      dark: '#193B32',
      light: '#F4F0E7',
    },
  });
}

export async function bookEventTickets(params: {
  userId: string;
  eventId: string;
  tickets: number;
  ipAddress?: string;
}) {
  const { userId, eventId, tickets, ipAddress } = params;

  const created = await prisma.$transaction(async (tx) => {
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
    >`SELECT id, name, event_code, venue, event_date, ticket_price_paise, seats_available, status, deleted_at FROM events WHERE id = ${eventId}::uuid FOR UPDATE`;

    const event = lockedEvents[0];
    if (!event || event.status !== 'ACTIVE' || event.deleted_at !== null) {
      throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found or no longer available');
    }

    if (event.event_date.getTime() <= Date.now()) {
      throw new AppError(400, 'PAST_EVENT', 'Cannot book tickets for an event that has already started');
    }

    if (event.seats_available < tickets) {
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
      SET seats_available = seats_available - ${tickets}, updated_at = NOW()
      WHERE id = ${eventId}::uuid AND seats_available >= ${tickets}
    `;

    if (updatedRows !== 1) {
      throw new AppError(409, 'INSUFFICIENT_SEATS', 'Not enough seats available');
    }

    const unitPricePaise = event.ticket_price_paise;
    const totalPricePaise = unitPricePaise * tickets;
    const bookingReference = generateBookingReference();

    const booking = await tx.booking.create({
      data: {
        bookingReference,
        userId,
        eventId,
        ticketCount: tickets,
        unitPricePaise,
        totalPricePaise,
        status: 'CONFIRMED',
      },
    });

    const generatedTickets: Array<{
      id: string;
      ticketCode: string;
      status: string;
      qrToken: string;
    }> = [];

    for (let i = 0; i < tickets; i++) {
      const ticketId = crypto.randomUUID();
      const rawToken = buildSignedQrToken(ticketId, eventId, booking.id);
      const tokenHash = hashOpaqueToken(rawToken);
      const ticketCode = `VYR-${randomCodeSegment(4)}-${randomCodeSegment(4)}`;

      const instance = await tx.ticketInstance.create({
        data: {
          id: ticketId,
          bookingId: booking.id,
          eventId,
          ticketCode,
          qrTokenHash: tokenHash,
          status: 'VALID',
        },
      });
      generatedTickets.push({
        id: instance.id,
        ticketCode: instance.ticketCode,
        status: instance.status,
        qrToken: rawToken,
      });
    }

    const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
    return { booking, event, user, generatedTickets };
  });

  const ticketsWithQr = await Promise.all(
    created.generatedTickets.map(async (t) => ({
      ...t,
      qrDataUrl: await generateQrDataUrl(t.qrToken),
    })),
  );

  await recordAuditLog({
    actorUserId: userId,
    action: 'BOOKING_CREATED',
    entityType: 'BOOKING',
    entityId: created.booking.id,
    metadata: {
      eventId,
      ticketCount: tickets,
      totalPricePaise: created.booking.totalPricePaise,
    },
    ipAddress,
  });

  await enqueueEmailNotification({
    userId,
    bookingId: created.booking.id,
    type: 'BOOKING_CONFIRMED',
    idempotencyKey: `booking-confirmed:${created.booking.id}`,
    payload: {
      to: created.user.email,
      subject: `VYORA Booking Confirmed — ${created.event.name} (${created.booking.bookingReference})`,
      text: `Booking Reference: ${created.booking.bookingReference}\nEvent: ${created.event.name}\nVenue: ${created.event.venue}\nTickets: ${tickets}\nTotal: INR ${(created.booking.totalPricePaise / 100).toFixed(2)}`,
      html: `<h2>Booking Confirmed</h2><p><strong>Reference:</strong> ${created.booking.bookingReference}</p><p><strong>Event:</strong> ${created.event.name} (${created.event.venue})</p><p><strong>Tickets:</strong> ${tickets}</p><p><strong>Total Paid:</strong> INR ${(created.booking.totalPricePaise / 100).toFixed(2)}</p>`,
    },
  });

  return {
    id: created.booking.id,
    bookingReference: created.booking.bookingReference,
    eventId: created.booking.eventId,
    ticketCount: created.booking.ticketCount,
    unitPricePaise: created.booking.unitPricePaise,
    totalPricePaise: created.booking.totalPricePaise,
    status: created.booking.status,
    bookedAt: created.booking.bookedAt.toISOString(),
    event: {
      id: created.event.id,
      eventCode: created.event.event_code,
      name: created.event.name,
      venue: created.event.venue,
      eventDate: created.event.event_date.toISOString(),
    },
    tickets: ticketsWithQr,
  };
}

export async function getUserBookings(userId: string) {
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
    ticketCount: b.ticketCount,
    unitPricePaise: b.unitPricePaise,
    totalPricePaise: b.totalPricePaise,
    status: b.status,
    bookedAt: b.bookedAt.toISOString(),
    cancelledAt: b.cancelledAt?.toISOString() ?? null,
    canCancel: b.status === 'CONFIRMED' && b.event.eventDate.getTime() > Date.now(),
    event: {
      ...b.event,
      eventDate: b.event.eventDate.toISOString(),
    },
    tickets: b.tickets.map((t) => ({
      ...t,
      qrToken:
        t.status === 'VALID' ? buildSignedQrToken(t.id, b.eventId, b.id) : undefined,
      checkedInAt: t.checkedInAt?.toISOString() ?? null,
    })),
  }));
}

export async function getUserBookingById(userId: string, bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      event: true,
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
        t.status !== 'CANCELLED'
          ? buildSignedQrToken(t.id, booking.eventId, booking.id)
          : undefined;
      return {
        id: t.id,
        ticketCode: t.ticketCode,
        status: t.status,
        checkedInAt: t.checkedInAt?.toISOString() ?? null,
        ...(qrToken ? { qrToken, qrDataUrl: await generateQrDataUrl(qrToken) } : {}),
      };
    }),
  );

  return {
    id: booking.id,
    bookingReference: booking.bookingReference,
    eventId: booking.eventId,
    ticketCount: booking.ticketCount,
    unitPricePaise: booking.unitPricePaise,
    totalPricePaise: booking.totalPricePaise,
    status: booking.status,
    bookedAt: booking.bookedAt.toISOString(),
    cancelledAt: booking.cancelledAt?.toISOString() ?? null,
    canCancel: booking.status === 'CONFIRMED' && booking.event.eventDate.getTime() > Date.now(),
    event: {
      id: booking.event.id,
      eventCode: booking.event.eventCode,
      name: booking.event.name,
      venue: booking.event.venue,
      category: booking.event.category,
      eventDate: booking.event.eventDate.toISOString(),
      status: booking.event.status,
      imageUrl: booking.event.imageUrl,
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
        cancelledAt: new Date(),
      },
    });

    await tx.ticketInstance.updateMany({
      where: { bookingId },
      data: { status: 'CANCELLED' },
    });

    await tx.event.update({
      where: { id: booking.event_id },
      data: { seatsAvailable: { increment: booking.ticket_count } },
    });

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
