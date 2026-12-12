import { prisma } from '../config/prisma.js';
import { AppError } from '../errors/AppError.js';
import { extractQrTokenFromInput, verifySignedQrPayload } from '../utils/qrCrypto.js';
import { hashOpaqueToken } from '../utils/tokens.js';
import { recordAuditLog } from './audit.service.js';

export async function lookupTicketStatus(params: { token?: string; ticketCode?: string }) {
  const rawInput = params.token ? extractQrTokenFromInput(params.token) : undefined;
  let tokenHash: string | undefined;

  if (rawInput) {
    if (!verifySignedQrPayload(rawInput)) {
      throw new AppError(400, 'INVALID_QR_TOKEN', 'QR ticket signature is invalid');
    }
    tokenHash = hashOpaqueToken(rawInput);
  }

  const normalizedCode = params.ticketCode?.trim().toUpperCase();
  const ticket = tokenHash
    ? await prisma.ticketInstance.findUnique({
        where: { qrTokenHash: tokenHash },
        include: {
          event: { select: { id: true, eventCode: true, name: true, venue: true, eventDate: true } },
          booking: { select: { bookingReference: true, status: true } },
        },
      })
    : await prisma.ticketInstance.findUnique({
        where: { ticketCode: normalizedCode },
        include: {
          event: { select: { id: true, eventCode: true, name: true, venue: true, eventDate: true } },
          booking: { select: { bookingReference: true, status: true } },
        },
      });

  if (!ticket) {
    throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket does not exist');
  }

  const isExpired =
    ticket.status === 'EXPIRED' ||
    (ticket.status === 'VALID' &&
      ticket.event.eventDate.getTime() + 6 * 60 * 60 * 1000 < Date.now());

  return {
    ticket: {
      id: ticket.id,
      ticketCode: ticket.ticketCode,
      status: isExpired ? 'EXPIRED' : ticket.status,
      checkedInAt: ticket.checkedInAt?.toISOString() ?? null,
      bookingReference: ticket.booking.bookingReference,
      event: {
        ...ticket.event,
        eventDate: ticket.event.eventDate.toISOString(),
      },
    },
  };
}

export async function verifyAndCheckInTicket(params: {
  token?: string;
  ticketCode?: string;
  verifierUserId: string;
  verifierRole?: string;
  ipAddress?: string;
}) {
  const { token, ticketCode, verifierUserId, verifierRole, ipAddress } = params;

  const rawInput = token ? extractQrTokenFromInput(token) : undefined;
  let tokenHash: string | undefined;
  if (rawInput) {
    if (!verifySignedQrPayload(rawInput)) {
      throw new AppError(400, 'INVALID_QR_TOKEN', 'QR ticket signature is invalid');
    }
    tokenHash = hashOpaqueToken(rawInput);
  }

  const normalizedCode = ticketCode?.trim().toUpperCase();

  const checkedIn = await prisma.$transaction(async (tx) => {
    const rows = tokenHash
      ? await tx.$queryRaw<
          Array<{
            id: string;
            ticket_code: string;
            status: string;
            checked_in_at: Date | null;
            booking_id: string;
            event_id: string;
          }>
        >`SELECT id, ticket_code, status, checked_in_at, booking_id, event_id FROM ticket_instances WHERE qr_token_hash = ${tokenHash} FOR UPDATE`
      : await tx.$queryRaw<
          Array<{
            id: string;
            ticket_code: string;
            status: string;
            checked_in_at: Date | null;
            booking_id: string;
            event_id: string;
          }>
        >`SELECT id, ticket_code, status, checked_in_at, booking_id, event_id FROM ticket_instances WHERE ticket_code = ${normalizedCode} FOR UPDATE`;

    const ticket = rows[0];
    if (!ticket) {
      throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket does not exist');
    }

    const eventRecord = await tx.event.findUnique({
      where: { id: ticket.event_id },
      include: { organizer: true },
    });

    if (
      verifierRole === 'ORGANIZER' &&
      eventRecord?.organizer?.userId !== verifierUserId
    ) {
      throw new AppError(403, 'FORBIDDEN', 'Organizers may only check in tickets for their own events');
    }

    if (ticket.status === 'CANCELLED') {
      throw new AppError(409, 'TICKET_CANCELLED', 'This ticket belongs to a cancelled booking');
    }

    if (ticket.status === 'USED') {
      throw new AppError(
        409,
        'TICKET_ALREADY_USED',
        `Ticket ${ticket.ticket_code} was already checked in`,
      );
    }

    if (
      ticket.status === 'EXPIRED' ||
      (eventRecord && eventRecord.eventDate.getTime() + 6 * 60 * 60 * 1000 < Date.now())
    ) {
      await tx.ticketInstance.update({
        where: { id: ticket.id },
        data: { status: 'EXPIRED' },
      });
      throw new AppError(409, 'TICKET_EXPIRED', `Ticket ${ticket.ticket_code} has expired`);
    }

    const updated = await tx.ticketInstance.update({
      where: { id: ticket.id },
      data: {
        status: 'USED',
        checkedInAt: new Date(),
        checkedInBy: verifierUserId,
      },
      include: {
        event: { select: { id: true, eventCode: true, name: true, venue: true, eventDate: true } },
        booking: { select: { bookingReference: true, status: true } },
      },
    });

    return updated;
  });

  await recordAuditLog({
    actorUserId: verifierUserId,
    action: 'TICKET_CHECKED_IN',
    entityType: 'TICKET',
    entityId: checkedIn.id,
    metadata: {
      ticketCode: checkedIn.ticketCode,
      eventId: checkedIn.eventId,
    },
    ipAddress,
  });

  return {
    status: 'CHECKED_IN',
    ticket: {
      id: checkedIn.id,
      ticketCode: checkedIn.ticketCode,
      checkedInAt: checkedIn.checkedInAt?.toISOString() ?? null,
      bookingReference: checkedIn.booking.bookingReference,
      event: {
        ...checkedIn.event,
        eventDate: checkedIn.event.eventDate.toISOString(),
      },
    },
  };
}
