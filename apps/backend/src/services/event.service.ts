import type { EventCategory, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { getRedisClient } from '../config/redis.js';
import { AppError } from '../errors/AppError.js';
import { recordAuditLog } from './audit.service.js';

export interface EventDto {
  id: string;
  eventCode: string;
  name: string;
  description: string;
  venue: string;
  category: EventCategory;
  eventDate: string;
  ticketPrice: number;
  ticketPricePaise: number;
  totalCapacity: number;
  seatsAvailable: number;
  imageUrl: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
}

function toEventDto(event: {
  id: string;
  eventCode: string;
  name: string;
  description: string;
  venue: string;
  category: EventCategory;
  eventDate: Date;
  ticketPricePaise: number;
  totalCapacity: number;
  seatsAvailable: number;
  imageUrl: string | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}): EventDto {
  return {
    id: event.id,
    eventCode: event.eventCode,
    name: event.name,
    description: event.description,
    venue: event.venue,
    category: event.category,
    eventDate: event.eventDate.toISOString(),
    ticketPrice: event.ticketPricePaise / 100,
    ticketPricePaise: event.ticketPricePaise,
    totalCapacity: event.totalCapacity,
    seatsAvailable: event.seatsAvailable,
    imageUrl: event.imageUrl,
    status: event.status,
    createdAt: event.createdAt.toISOString(),
    updatedAt: event.updatedAt.toISOString(),
  };
}

async function invalidateEventCache(): Promise<void> {
  const redis = getRedisClient();
  if (!redis) {
    return;
  }
  try {
    const keys = await redis.keys('vyora:events:*');
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  } catch {
    // Non-fatal cache invalidation miss
  }
}

export async function createEvent(
  input: {
    eventCode: string;
    name: string;
    description: string;
    venue: string;
    category: EventCategory;
    eventDate: string;
    ticketPrice: number;
    totalCapacity: number;
    imageUrl?: string;
  },
  actorUserId: string,
  ipAddress?: string,
): Promise<EventDto> {
  const parsedDate = new Date(input.eventDate);
  if (Number.isNaN(parsedDate.getTime()) || parsedDate.getTime() <= Date.now()) {
    throw new AppError(400, 'INVALID_EVENT_DATE', 'Event date must be in the future');
  }

  const normalizedCode = input.eventCode.trim().toUpperCase();
  const existing = await prisma.event.findUnique({ where: { eventCode: normalizedCode } });
  if (existing) {
    throw new AppError(409, 'DUPLICATE_EVENT_CODE', `Event code ${normalizedCode} already exists`);
  }

  const ticketPricePaise = Math.round(input.ticketPrice * 100);

  const event = await prisma.event.create({
    data: {
      eventCode: normalizedCode,
      name: input.name.trim(),
      description: input.description.trim(),
      venue: input.venue.trim(),
      category: input.category,
      eventDate: parsedDate,
      ticketPricePaise,
      totalCapacity: input.totalCapacity,
      seatsAvailable: input.totalCapacity,
      imageUrl: input.imageUrl ? input.imageUrl.trim() : null,
      status: 'ACTIVE',
    },
  });

  await recordAuditLog({
    actorUserId,
    action: 'EVENT_CREATED',
    entityType: 'EVENT',
    entityId: event.id,
    metadata: { eventCode: event.eventCode, ticketPricePaise, totalCapacity: event.totalCapacity },
    ipAddress,
  });

  await invalidateEventCache();
  return toEventDto(event);
}

export async function listUpcomingEvents(params: {
  page?: number;
  limit?: number;
  sortBy?: 'date_asc' | 'date_desc' | 'price_asc' | 'price_desc';
  includePast?: boolean;
}) {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(50, Math.max(1, params.limit ?? 12));
  const skip = (page - 1) * limit;

  const cacheKey = `vyora:events:list:${page}:${limit}:${params.sortBy ?? 'date_asc'}:${Boolean(params.includePast)}`;
  const redis = getRedisClient();
  if (redis && !params.includePast) {
    try {
      const cached = await redis.get(cacheKey);
      if (cached) {
        return JSON.parse(cached) as {
          events: EventDto[];
          pagination: { page: number; limit: number; total: number; totalPages: number };
        };
      }
    } catch {
      // Fall back to PostgreSQL
    }
  }

  const where: Prisma.EventWhereInput = {
    status: 'ACTIVE',
    deletedAt: null,
    ...(params.includePast ? {} : { eventDate: { gt: new Date() } }),
  };

  let orderBy: Prisma.EventOrderByWithRelationInput = { eventDate: 'asc' };
  if (params.sortBy === 'date_desc') orderBy = { eventDate: 'desc' };
  if (params.sortBy === 'price_asc') orderBy = { ticketPricePaise: 'asc' };
  if (params.sortBy === 'price_desc') orderBy = { ticketPricePaise: 'desc' };

  const [rows, total] = await prisma.$transaction([
    prisma.event.findMany({ where, orderBy, skip, take: limit }),
    prisma.event.count({ where }),
  ]);

  const result = {
    events: rows.map(toEventDto),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };

  if (redis && !params.includePast) {
    try {
      await redis.set(cacheKey, JSON.stringify(result), 'EX', 30);
    } catch {
      // Non-fatal
    }
  }

  return result;
}

export async function searchEvents(params: {
  q?: string;
  name?: string;
  venue?: string;
  category?: EventCategory;
  startDate?: string;
  endDate?: string;
  minPrice?: number;
  maxPrice?: number;
  page?: number;
  limit?: number;
  sortBy?: 'date_asc' | 'date_desc' | 'price_asc' | 'price_desc';
  includePast?: boolean;
}) {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(50, Math.max(1, params.limit ?? 12));
  const skip = (page - 1) * limit;

  const andConditions: Prisma.EventWhereInput[] = [
    { status: 'ACTIVE' },
    { deletedAt: null },
  ];

  if (!params.includePast) {
    andConditions.push({ eventDate: { gt: new Date() } });
  }

  if (params.q && params.q.trim()) {
    const term = params.q.trim();
    andConditions.push({
      OR: [
        { name: { contains: term, mode: 'insensitive' } },
        { venue: { contains: term, mode: 'insensitive' } },
        { description: { contains: term, mode: 'insensitive' } },
        { eventCode: { contains: term, mode: 'insensitive' } },
      ],
    });
  }

  if (params.name && params.name.trim()) {
    andConditions.push({ name: { contains: params.name.trim(), mode: 'insensitive' } });
  }

  if (params.venue && params.venue.trim()) {
    andConditions.push({ venue: { contains: params.venue.trim(), mode: 'insensitive' } });
  }

  if (params.category) {
    andConditions.push({ category: params.category });
  }

  if (params.startDate) {
    const start = new Date(params.startDate);
    if (!Number.isNaN(start.getTime())) {
      andConditions.push({ eventDate: { gte: start } });
    }
  }

  if (params.endDate) {
    const end = new Date(params.endDate);
    if (!Number.isNaN(end.getTime())) {
      andConditions.push({ eventDate: { lte: end } });
    }
  }

  if (params.minPrice !== undefined && Number.isFinite(params.minPrice)) {
    andConditions.push({ ticketPricePaise: { gte: Math.round(params.minPrice * 100) } });
  }

  if (params.maxPrice !== undefined && Number.isFinite(params.maxPrice)) {
    andConditions.push({ ticketPricePaise: { lte: Math.round(params.maxPrice * 100) } });
  }

  let orderBy: Prisma.EventOrderByWithRelationInput = { eventDate: 'asc' };
  if (params.sortBy === 'date_desc') orderBy = { eventDate: 'desc' };
  if (params.sortBy === 'price_asc') orderBy = { ticketPricePaise: 'asc' };
  if (params.sortBy === 'price_desc') orderBy = { ticketPricePaise: 'desc' };

  const where: Prisma.EventWhereInput = { AND: andConditions };

  const [rows, total] = await prisma.$transaction([
    prisma.event.findMany({ where, orderBy, skip, take: limit }),
    prisma.event.count({ where }),
  ]);

  return {
    events: rows.map(toEventDto),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getEventById(eventId: string): Promise<EventDto> {
  const event = await prisma.event.findFirst({
    where: { id: eventId, status: 'ACTIVE', deletedAt: null },
  });
  if (!event) {
    throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
  }
  return toEventDto(event);
}

export async function updateEvent(
  eventId: string,
  input: {
    eventCode?: string;
    name?: string;
    description?: string;
    venue?: string;
    category?: EventCategory;
    eventDate?: string;
    ticketPrice?: number;
    totalCapacity?: number;
    imageUrl?: string;
  },
  actorUserId: string,
  ipAddress?: string,
): Promise<EventDto> {
  const existing = await prisma.event.findFirst({
    where: { id: eventId, status: 'ACTIVE', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
  }

  if (input.eventCode) {
    const normalizedCode = input.eventCode.trim().toUpperCase();
    if (normalizedCode !== existing.eventCode) {
      const collision = await prisma.event.findUnique({ where: { eventCode: normalizedCode } });
      if (collision) {
        throw new AppError(409, 'DUPLICATE_EVENT_CODE', `Event code ${normalizedCode} already exists`);
      }
    }
  }

  let parsedDate: Date | undefined;
  if (input.eventDate) {
    parsedDate = new Date(input.eventDate);
    if (Number.isNaN(parsedDate.getTime()) || parsedDate.getTime() <= Date.now()) {
      throw new AppError(400, 'INVALID_EVENT_DATE', 'Updated event date must be in the future');
    }
  }

  const bookedSeats = existing.totalCapacity - existing.seatsAvailable;
  let nextTotalCapacity = existing.totalCapacity;
  let nextSeatsAvailable = existing.seatsAvailable;

  if (input.totalCapacity !== undefined) {
    if (input.totalCapacity < bookedSeats) {
      throw new AppError(
        400,
        'INVALID_CAPACITY',
        `Total capacity cannot be less than already booked seats (${bookedSeats})`,
      );
    }
    nextTotalCapacity = input.totalCapacity;
    nextSeatsAvailable = input.totalCapacity - bookedSeats;
  }

  const nextPricePaise =
    input.ticketPrice !== undefined ? Math.round(input.ticketPrice * 100) : existing.ticketPricePaise;

  const updated = await prisma.event.update({
    where: { id: eventId },
    data: {
      ...(input.eventCode ? { eventCode: input.eventCode.trim().toUpperCase() } : {}),
      ...(input.name ? { name: input.name.trim() } : {}),
      ...(input.description ? { description: input.description.trim() } : {}),
      ...(input.venue ? { venue: input.venue.trim() } : {}),
      ...(input.category ? { category: input.category } : {}),
      ...(parsedDate ? { eventDate: parsedDate } : {}),
      ticketPricePaise: nextPricePaise,
      totalCapacity: nextTotalCapacity,
      seatsAvailable: nextSeatsAvailable,
      ...(input.imageUrl !== undefined
        ? { imageUrl: input.imageUrl ? input.imageUrl.trim() : null }
        : {}),
    },
  });

  if (nextPricePaise !== existing.ticketPricePaise) {
    await recordAuditLog({
      actorUserId,
      action: 'EVENT_PRICE_CHANGED',
      entityType: 'EVENT',
      entityId: eventId,
      metadata: {
        oldPricePaise: existing.ticketPricePaise,
        newPricePaise: nextPricePaise,
      },
      ipAddress,
    });
  } else {
    await recordAuditLog({
      actorUserId,
      action: 'EVENT_UPDATED',
      entityType: 'EVENT',
      entityId: eventId,
      ipAddress,
    });
  }

  await invalidateEventCache();
  return toEventDto(updated);
}

export async function addSeatsToEvent(
  eventId: string,
  seatsToAdd: number,
  actorUserId: string,
  ipAddress?: string,
): Promise<EventDto> {
  const existing = await prisma.event.findFirst({
    where: { id: eventId, status: 'ACTIVE', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
  }

  const updated = await prisma.event.update({
    where: { id: eventId },
    data: {
      totalCapacity: { increment: seatsToAdd },
      seatsAvailable: { increment: seatsToAdd },
    },
  });

  await recordAuditLog({
    actorUserId,
    action: 'SEATS_ADDED',
    entityType: 'EVENT',
    entityId: eventId,
    metadata: { seatsAdded: seatsToAdd, newAvailable: updated.seatsAvailable },
    ipAddress,
  });

  await invalidateEventCache();
  return toEventDto(updated);
}

/**
 * Soft-deletes/archives an event so historical bookings and ticket records remain consistent.
 */
export async function deleteEvent(
  eventId: string,
  actorUserId: string,
  ipAddress?: string,
): Promise<{ archived: true; id: string }> {
  const existing = await prisma.event.findFirst({
    where: { id: eventId, status: 'ACTIVE', deletedAt: null },
  });
  if (!existing) {
    throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
  }

  await prisma.event.update({
    where: { id: eventId },
    data: {
      status: 'ARCHIVED',
      deletedAt: new Date(),
    },
  });

  await recordAuditLog({
    actorUserId,
    action: 'EVENT_DELETED',
    entityType: 'EVENT',
    entityId: eventId,
    metadata: { eventCode: existing.eventCode },
    ipAddress,
  });

  await invalidateEventCache();
  return { archived: true, id: eventId };
}
