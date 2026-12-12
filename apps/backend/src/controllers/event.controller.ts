import type { Request, Response } from 'express';
import { EVENT_CATEGORIES, type EventCategory } from '@vyora/shared';
import { z } from 'zod';
import { AppError } from '../errors/AppError.js';
import * as bookingService from '../services/booking.service.js';
import * as eventService from '../services/event.service.js';

const uuidParamSchema = z.string().uuid('Invalid event ID');

function parseUuid(raw: string | string[] | undefined): string {
  const parsed = uuidParamSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(400, 'INVALID_ID', 'Invalid event identifier');
  }
  return parsed.data;
}

export async function createEvent(req: Request, res: Response): Promise<void> {
  const event = await eventService.createEvent(
    req.body,
    { id: req.user!.id, role: req.user!.role },
    req.ip,
  );
  res.status(201).json({ event });
}

export async function listEvents(req: Request, res: Response): Promise<void> {
  const page = Number(req.query.page ?? 1);
  const limit = Number(req.query.limit ?? 12);
  const sortBy = req.query.sortBy as
    | 'date_asc'
    | 'date_desc'
    | 'price_asc'
    | 'price_desc'
    | undefined;
  const includePast =
    req.query.includePast === 'true' &&
    (req.user?.role === 'ADMIN' || req.user?.role === 'ORGANIZER');
  const onlyOwned = req.query.onlyOwned === 'true' && req.user?.role === 'ORGANIZER';

  const result = await eventService.listUpcomingEvents({
    page: Number.isFinite(page) ? page : 1,
    limit: Number.isFinite(limit) ? limit : 12,
    sortBy,
    includePast,
    actor: req.user,
    onlyOwned,
  });
  res.status(200).json(result);
}

export async function searchEvents(req: Request, res: Response): Promise<void> {
  const rawCategory = typeof req.query.category === 'string' ? req.query.category.toUpperCase() : undefined;
  const category =
    rawCategory && (EVENT_CATEGORIES as readonly string[]).includes(rawCategory)
      ? (rawCategory as EventCategory)
      : undefined;

  const minPrice = req.query.minPrice !== undefined ? Number(req.query.minPrice) : undefined;
  const maxPrice = req.query.maxPrice !== undefined ? Number(req.query.maxPrice) : undefined;
  const page = Number(req.query.page ?? 1);
  const limit = Number(req.query.limit ?? 12);
  const sortBy = req.query.sortBy as
    | 'date_asc'
    | 'date_desc'
    | 'price_asc'
    | 'price_desc'
    | undefined;

  const result = await eventService.searchEvents({
    q: typeof req.query.q === 'string' ? req.query.q : undefined,
    name: typeof req.query.name === 'string' ? req.query.name : undefined,
    venue: typeof req.query.venue === 'string' ? req.query.venue : undefined,
    category,
    organizerId: typeof req.query.organizerId === 'string' ? req.query.organizerId : undefined,
    startDate: typeof req.query.startDate === 'string' ? req.query.startDate : undefined,
    endDate: typeof req.query.endDate === 'string' ? req.query.endDate : undefined,
    minPrice,
    maxPrice,
    page: Number.isFinite(page) ? page : 1,
    limit: Number.isFinite(limit) ? limit : 12,
    sortBy,
    includePast:
      req.query.includePast === 'true' &&
      (req.user?.role === 'ADMIN' || req.user?.role === 'ORGANIZER'),
  });
  res.status(200).json(result);
}

export async function getEvent(req: Request, res: Response): Promise<void> {
  const id = parseUuid(req.params.id);
  const event = await eventService.getEventById(id);
  res.status(200).json({ event });
}

export async function updateEvent(req: Request, res: Response): Promise<void> {
  const id = parseUuid(req.params.id);
  const event = await eventService.updateEvent(
    id,
    req.body,
    { id: req.user!.id, role: req.user!.role },
    req.ip,
  );
  res.status(200).json({ event });
}

export async function deleteEvent(req: Request, res: Response): Promise<void> {
  const id = parseUuid(req.params.id);
  const result = await eventService.deleteEvent(
    id,
    { id: req.user!.id, role: req.user!.role },
    req.ip,
  );
  res.status(200).json(result);
}

export async function addSeats(req: Request, res: Response): Promise<void> {
  const id = parseUuid(req.params.id);
  const event = await eventService.addSeatsToEvent(
    id,
    req.body.seats,
    { id: req.user!.id, role: req.user!.role },
    req.ip,
  );
  res.status(200).json({ event });
}

export async function bookTickets(req: Request, res: Response): Promise<void> {
  const id = parseUuid(req.params.id);
  const booking = await bookingService.bookEventTickets({
    userId: req.user!.id,
    eventId: id,
    tickets: req.body.tickets,
    attendeeName: req.body.attendeeName,
    attendeePhone: req.body.attendeePhone,
    attendeeEmail: req.body.attendeeEmail,
    ipAddress: req.ip,
  });
  res.status(201).json({ booking });
}
