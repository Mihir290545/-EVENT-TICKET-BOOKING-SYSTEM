import type { EventCategory, Prisma } from '@prisma/client';
import type { Role } from '@vyora/shared';
import { prisma } from '../config/prisma.js';
import { getRedisClient } from '../config/redis.js';
import { AppError } from '../errors/AppError.js';
import { recordAuditLog } from './audit.service.js';
import { releaseExpiredPaymentHolds } from './payment.service.js';

export interface OrganizerSummaryDto {
  id: string;
  name: string;
  slug: string;
  description: string;
  contactEmail: string;
  website: string | null;
}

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
  organizerId: string | null;
  organizer: OrganizerSummaryDto | null;
  createdAt: string;
  updatedAt: string;
}

type EventWithOrganizer = Prisma.EventGetPayload<{
  include: {
    organizer: {
      select: {
        id: true;
        name: true;
        slug: true;
        description: true;
        contactEmail: true;
        website: true;
      };
    };
  };
}>;

const ORGANIZER_SELECT = {
  id: true,
  name: true,
  slug: true,
  description: true,
  contactEmail: true,
  website: true,
} as const;

function toEventDto(event: EventWithOrganizer): EventDto {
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
    organizerId: event.organizerId,
    organizer: event.organizer
      ? {
          id: event.organizer.id,
          name: event.organizer.name,
          slug: event.organizer.slug,
          description: event.organizer.description,
          contactEmail: event.organizer.contactEmail,
          website: event.organizer.website,
        }
      : null,
    createdAt: event.createdAt.toISOString(),
    updatedAt: event.updatedAt.toISOString(),
  };
}

export async function invalidateEventCache(): Promise<void> {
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
    // Non-fatal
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
    organizerId?: string | null;
  },
  actor: { id: string; role: Role },
  ipAddress?: string,
): Promise<EventDto> {
  const parsedDate = new Date(input.eventDate);
  if (Number.isNaN(parsedDate.getTime()) || parsedDate.getTime() <= Date.now()) {
    throw new AppError(400, 'INVALID_EVENT_DATE', 'Event date must be in the future');
  }

  let resolvedOrganizerId: string | null = input.organizerId ?? null;
  if (actor.role === 'ORGANIZER') {
    const ownOrg = await prisma.organizer.findUnique({ where: { userId: actor.id } });
    if (!ownOrg) {
      throw new AppError(403, 'ORGANIZER_PROFILE_REQUIRED', 'No organizer profile is linked to this account');
    }
    resolvedOrganizerId = ownOrg.id;
  } else if (resolvedOrganizerId) {
    const orgExists = await prisma.organizer.findUnique({ where: { id: resolvedOrganizerId } });
    if (!orgExists) {
      throw new AppError(404, 'ORGANIZER_NOT_FOUND', 'Specified organizer does not exist');
    }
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
      organizerId: resolvedOrganizerId,
      status: 'ACTIVE',
    },
    include: { organizer: { select: ORGANIZER_SELECT } },
  });

  await recordAuditLog({
    actorUserId: actor.id,
    action: 'EVENT_CREATED',
    entityType: 'EVENT',
    entityId: event.id,
    metadata: {
      eventCode: event.eventCode,
      ticketPricePaise,
      totalCapacity: event.totalCapacity,
      organizerId: resolvedOrganizerId,
    },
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
  actor?: { id: string; role: Role };
  onlyOwned?: boolean;
}) {
  await releaseExpiredPaymentHolds();

  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(50, Math.max(1, params.limit ?? 12));
  const skip = (page - 1) * limit;

  let organizerFilter: string | undefined;
  if (params.onlyOwned && params.actor?.role === 'ORGANIZER') {
    const org = await prisma.organizer.findUnique({ where: { userId: params.actor.id } });
    organizerFilter = org?.id ?? '00000000-0000-0000-0000-000000000000';
  }

  const where: Prisma.EventWhereInput = {
    status: 'ACTIVE',
    deletedAt: null,
    ...(params.includePast ? {} : { eventDate: { gt: new Date() } }),
    ...(organizerFilter ? { organizerId: organizerFilter } : {}),
  };

  let orderBy: Prisma.EventOrderByWithRelationInput = { eventDate: 'asc' };
  if (params.sortBy === 'date_desc') orderBy = { eventDate: 'desc' };
  if (params.sortBy === 'price_asc') orderBy = { ticketPricePaise: 'asc' };
  if (params.sortBy === 'price_desc') orderBy = { ticketPricePaise: 'desc' };

  const [rows, total] = await prisma.$transaction([
    prisma.event.findMany({
      where,
      orderBy,
      skip,
      take: limit,
      include: { organizer: { select: ORGANIZER_SELECT } },
    }),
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

export async function searchEvents(params: {
  q?: string;
  name?: string;
  venue?: string;
  category?: EventCategory;
  organizerId?: string;
  startDate?: string;
  endDate?: string;
  minPrice?: number;
  maxPrice?: number;
  page?: number;
  limit?: number;
  sortBy?: 'date_asc' | 'date_desc' | 'price_asc' | 'price_desc';
  includePast?: boolean;
}) {
  await releaseExpiredPaymentHolds();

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
        { organizer: { name: { contains: term, mode: 'insensitive' } } },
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

  if (params.organizerId) {
    andConditions.push({ organizerId: params.organizerId });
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
    prisma.event.findMany({
      where,
      orderBy,
      skip,
      take: limit,
      include: { organizer: { select: ORGANIZER_SELECT } },
    }),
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
  await releaseExpiredPaymentHolds(prisma, eventId);

  const event = await prisma.event.findFirst({
    where: { id: eventId, status: 'ACTIVE', deletedAt: null },
    include: { organizer: { select: ORGANIZER_SELECT } },
  });
  if (!event) {
    throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
  }
  return toEventDto(event);
}

async function assertCanManageEvent(eventId: string, actor: { id: string; role: Role }) {
  const existing = await prisma.event.findFirst({
    where: { id: eventId, status: 'ACTIVE', deletedAt: null },
    include: { organizer: true },
  });
  if (!existing) {
    throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
  }
  if (actor.role === 'ORGANIZER') {
    if (!existing.organizer || existing.organizer.userId !== actor.id) {
      throw new AppError(403, 'FORBIDDEN', 'Organizers can only manage their own assigned events');
    }
  } else if (actor.role !== 'ADMIN') {
    throw new AppError(403, 'FORBIDDEN', 'Insufficient permissions');
  }
  return existing;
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
    organizerId?: string | null;
  },
  actor: { id: string; role: Role },
  ipAddress?: string,
): Promise<EventDto> {
  const existing = await assertCanManageEvent(eventId, actor);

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
        `Total capacity cannot be less than already reserved seats (${bookedSeats})`,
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
      ...(actor.role === 'ADMIN' && input.organizerId !== undefined
        ? { organizerId: input.organizerId }
        : {}),
    },
    include: { organizer: { select: ORGANIZER_SELECT } },
  });

  if (nextPricePaise !== existing.ticketPricePaise) {
    await recordAuditLog({
      actorUserId: actor.id,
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
      actorUserId: actor.id,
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
  actor: { id: string; role: Role },
  ipAddress?: string,
): Promise<EventDto> {
  await assertCanManageEvent(eventId, actor);

  const updated = await prisma.event.update({
    where: { id: eventId },
    data: {
      totalCapacity: { increment: seatsToAdd },
      seatsAvailable: { increment: seatsToAdd },
    },
    include: { organizer: { select: ORGANIZER_SELECT } },
  });

  await recordAuditLog({
    actorUserId: actor.id,
    action: 'SEATS_ADDED',
    entityType: 'EVENT',
    entityId: eventId,
    metadata: { seatsAdded: seatsToAdd, newAvailable: updated.seatsAvailable },
    ipAddress,
  });

  await invalidateEventCache();
  return toEventDto(updated);
}

export async function deleteEvent(
  eventId: string,
  actor: { id: string; role: Role },
  ipAddress?: string,
): Promise<{ archived: true; id: string }> {
  const existing = await assertCanManageEvent(eventId, actor);

  await prisma.event.update({
    where: { id: eventId },
    data: {
      status: 'ARCHIVED',
      deletedAt: new Date(),
    },
  });

  await recordAuditLog({
    actorUserId: actor.id,
    action: 'EVENT_DELETED',
    entityType: 'EVENT',
    entityId: eventId,
    metadata: { eventCode: existing.eventCode },
    ipAddress,
  });

  await invalidateEventCache();
  return { archived: true, id: eventId };
}
