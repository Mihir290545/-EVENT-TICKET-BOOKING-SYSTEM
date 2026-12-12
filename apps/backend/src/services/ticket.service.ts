import { prisma } from '../config/prisma.js';
import { AppError } from '../errors/AppError.js';
import { verifySignedQrPayload } from '../utils/qrCrypto.js';
import { hashOpaqueToken } from '../utils/tokens.js';
import { recordAuditLog } from './audit.service.js';

export async function verifyAndCheckInTicket(params: {
  token?: string;
  ticketCode?: string;
  verifierUserId: string;
  ipAddress?: string;
}) {
  const { token, ticketCode, verifierUserId, ipAddress } = params;

  let tokenHash: string | undefined;
  if (token) {
    if (!verifySignedQrPayload(token)) {
      throw new AppError(400, 'INVALID_QR_TOKEN', 'QR ticket signature is invalid');
    }
    tokenHash = hashOpaqueToken(token);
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
