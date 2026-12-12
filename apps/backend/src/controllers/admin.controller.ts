import type { Request, Response } from 'express';
import { prisma } from '../config/prisma.js';

export async function getAdminBookings(req: Request, res: Response): Promise<void> {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 50)));
  const bookings = await prisma.booking.findMany({
    orderBy: { bookedAt: 'desc' },
    take: limit,
    include: {
      user: { select: { id: true, name: true, email: true } },
      event: { select: { id: true, eventCode: true, name: true, eventDate: true } },
      payments: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { provider: true, providerOrderId: true, providerPaymentId: true, status: true },
      },
    },
  });
  res.status(200).json({ bookings });
}

export async function getAdminPayments(req: Request, res: Response): Promise<void> {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 50)));
  const payments = await prisma.payment.findMany({
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: {
      user: { select: { id: true, name: true, email: true } },
      booking: {
        select: {
          bookingReference: true,
          status: true,
          attendeeName: true,
          event: { select: { eventCode: true, name: true } },
        },
      },
    },
  });
  res.status(200).json({ payments });
}

export async function getAuditLogs(req: Request, res: Response): Promise<void> {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 50)));
  const logs = await prisma.auditLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: {
      actor: { select: { id: true, name: true, email: true, role: true } },
    },
  });
  res.status(200).json({ logs });
}

export async function getNotificationStatus(req: Request, res: Response): Promise<void> {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 50)));
  const notifications = await prisma.notification.findMany({
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
  res.status(200).json({ notifications });
}

export async function getAdminOverview(_req: Request, res: Response): Promise<void> {
  const [
    totalEvents,
    activeEvents,
    totalOrganizers,
    totalBookings,
    confirmedBookings,
    successfulPayments,
    checkedInTickets,
  ] = await prisma.$transaction([
    prisma.event.count({ where: { deletedAt: null } }),
    prisma.event.count({
      where: { status: 'ACTIVE', deletedAt: null, eventDate: { gt: new Date() } },
    }),
    prisma.organizer.count(),
    prisma.booking.count(),
    prisma.booking.count({ where: { status: 'CONFIRMED' } }),
    prisma.payment.count({ where: { status: 'SUCCESSFUL' } }),
    prisma.ticketInstance.count({ where: { status: 'USED' } }),
  ]);

  res.status(200).json({
    metrics: {
      totalEvents,
      activeEvents,
      totalOrganizers,
      totalBookings,
      confirmedBookings,
      successfulPayments,
      checkedInTickets,
    },
  });
}
