import type { Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../errors/AppError.js';
import * as bookingService from '../services/booking.service.js';
import * as ticketService from '../services/ticket.service.js';

const uuidParamSchema = z.string().uuid('Invalid booking ID');

function parseUuid(raw: string | string[] | undefined): string {
  const parsed = uuidParamSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(400, 'INVALID_ID', 'Invalid booking identifier');
  }
  return parsed.data;
}

export async function getMyBookings(req: Request, res: Response): Promise<void> {
  const bookings = await bookingService.getUserBookings(req.user!.id);
  res.status(200).json({ bookings });
}

export async function getMyBookingById(req: Request, res: Response): Promise<void> {
  const id = parseUuid(req.params.id);
  const booking = await bookingService.getUserBookingById(req.user!.id, id);
  res.status(200).json({ booking });
}

export async function cancelBooking(req: Request, res: Response): Promise<void> {
  const id = parseUuid(req.params.id);
  const result = await bookingService.cancelBooking({
    userId: req.user!.id,
    bookingId: id,
    ipAddress: req.ip,
  });
  res.status(200).json({ booking: result });
}

export async function lookupTicketQr(req: Request, res: Response): Promise<void> {
  const token = typeof req.query.token === 'string' ? req.query.token : undefined;
  const ticketCode = typeof req.query.ticketCode === 'string' ? req.query.ticketCode : undefined;
  if (!token && !ticketCode) {
    throw new AppError(400, 'MISSING_TICKET_QUERY', 'Provide token or ticketCode query parameter');
  }
  const result = await ticketService.lookupTicketStatus({ token, ticketCode });
  res.status(200).json(result);
}

export async function verifyTicketQr(req: Request, res: Response): Promise<void> {
  const result = await ticketService.verifyAndCheckInTicket({
    token: req.body.token,
    ticketCode: req.body.ticketCode,
    verifierUserId: req.user!.id,
    verifierRole: req.user!.role,
    ipAddress: req.ip,
  });
  res.status(200).json(result);
}
