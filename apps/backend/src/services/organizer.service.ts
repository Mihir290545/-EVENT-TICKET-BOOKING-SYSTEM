import type { Role } from '@vyora/shared';
import { prisma } from '../config/prisma.js';
import { AppError } from '../errors/AppError.js';
import { recordAuditLog } from './audit.service.js';

function toSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90);
}

export async function listOrganizers() {
  const rows = await prisma.organizer.findMany({
    orderBy: { name: 'asc' },
    include: {
      _count: {
        select: {
          events: { where: { status: 'ACTIVE', deletedAt: null } },
        },
      },
    },
  });

  return rows.map((o) => ({
    id: o.id,
    name: o.name,
    slug: o.slug,
    description: o.description,
    contactEmail: o.contactEmail,
    contactPhone: o.contactPhone,
    website: o.website,
    userId: o.userId,
    activeEventCount: o._count.events,
    createdAt: o.createdAt.toISOString(),
  }));
}

export async function getOrganizerById(id: string) {
  const organizer = await prisma.organizer.findUnique({
    where: { id },
    include: {
      events: {
        where: { status: 'ACTIVE', deletedAt: null, eventDate: { gt: new Date() } },
        orderBy: { eventDate: 'asc' },
      },
    },
  });
  if (!organizer) {
    throw new AppError(404, 'ORGANIZER_NOT_FOUND', 'Organizer not found');
  }
  return {
    id: organizer.id,
    name: organizer.name,
    slug: organizer.slug,
    description: organizer.description,
    contactEmail: organizer.contactEmail,
    contactPhone: organizer.contactPhone,
    website: organizer.website,
    userId: organizer.userId,
    createdAt: organizer.createdAt.toISOString(),
    events: organizer.events.map((e) => ({
      id: e.id,
      eventCode: e.eventCode,
      name: e.name,
      venue: e.venue,
      category: e.category,
      eventDate: e.eventDate.toISOString(),
      ticketPrice: e.ticketPricePaise / 100,
      ticketPricePaise: e.ticketPricePaise,
      seatsAvailable: e.seatsAvailable,
      totalCapacity: e.totalCapacity,
      imageUrl: e.imageUrl,
    })),
  };
}

export async function createOrganizer(
  input: {
    name: string;
    slug?: string;
    description: string;
    contactEmail: string;
    contactPhone?: string;
    website?: string;
    userEmail?: string;
  },
  actorUserId: string,
  ipAddress?: string,
) {
  const slug = input.slug ? toSlug(input.slug) : toSlug(input.name);
  const existingSlug = await prisma.organizer.findUnique({ where: { slug } });
  if (existingSlug) {
    throw new AppError(409, 'DUPLICATE_ORGANIZER_SLUG', `Organizer slug "${slug}" already exists`);
  }

  let linkedUserId: string | null = null;
  if (input.userEmail) {
    const user = await prisma.user.findUnique({
      where: { email: input.userEmail.trim().toLowerCase() },
    });
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'Linked organizer user email does not exist');
    }
    if (user.role === 'USER') {
      await prisma.user.update({ where: { id: user.id }, data: { role: 'ORGANIZER' } });
    }
    linkedUserId = user.id;
  }

  const organizer = await prisma.organizer.create({
    data: {
      name: input.name.trim(),
      slug,
      description: input.description.trim(),
      contactEmail: input.contactEmail.trim().toLowerCase(),
      contactPhone: input.contactPhone ? input.contactPhone.trim() : null,
      website: input.website ? input.website.trim() : null,
      userId: linkedUserId,
    },
  });

  await recordAuditLog({
    actorUserId,
    action: 'ORGANIZER_CREATED',
    entityType: 'ORGANIZER',
    entityId: organizer.id,
    metadata: { name: organizer.name, slug: organizer.slug },
    ipAddress,
  });

  return organizer;
}

export async function updateOrganizer(
  id: string,
  input: {
    name?: string;
    description?: string;
    contactEmail?: string;
    contactPhone?: string;
    website?: string;
    userEmail?: string;
  },
  actor: { id: string; role: Role },
  ipAddress?: string,
) {
  const existing = await prisma.organizer.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError(404, 'ORGANIZER_NOT_FOUND', 'Organizer not found');
  }

  if (actor.role !== 'ADMIN' && existing.userId !== actor.id) {
    throw new AppError(403, 'FORBIDDEN', 'You can only update your own organizer profile');
  }

  let linkedUserId = existing.userId;
  if (input.userEmail !== undefined && actor.role === 'ADMIN') {
    if (!input.userEmail) {
      linkedUserId = null;
    } else {
      const user = await prisma.user.findUnique({
        where: { email: input.userEmail.trim().toLowerCase() },
      });
      if (!user) {
        throw new AppError(404, 'USER_NOT_FOUND', 'Linked organizer user email does not exist');
      }
      if (user.role === 'USER') {
        await prisma.user.update({ where: { id: user.id }, data: { role: 'ORGANIZER' } });
      }
      linkedUserId = user.id;
    }
  }

  const updated = await prisma.organizer.update({
    where: { id },
    data: {
      ...(input.name ? { name: input.name.trim() } : {}),
      ...(input.description ? { description: input.description.trim() } : {}),
      ...(input.contactEmail ? { contactEmail: input.contactEmail.trim().toLowerCase() } : {}),
      ...(input.contactPhone !== undefined
        ? { contactPhone: input.contactPhone ? input.contactPhone.trim() : null }
        : {}),
      ...(input.website !== undefined
        ? { website: input.website ? input.website.trim() : null }
        : {}),
      userId: linkedUserId,
    },
  });

  await recordAuditLog({
    actorUserId: actor.id,
    action: 'ORGANIZER_UPDATED',
    entityType: 'ORGANIZER',
    entityId: updated.id,
    ipAddress,
  });

  return updated;
}

export async function getOrganizerByUserId(userId: string) {
  return prisma.organizer.findUnique({ where: { userId } });
}
