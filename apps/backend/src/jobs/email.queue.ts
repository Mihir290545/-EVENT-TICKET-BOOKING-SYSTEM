import type { NotificationType } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { logger } from '../utils/logger.js';
import { deliverEmailViaTransport, type EmailPayload } from '../services/email.service.js';

interface QueuedEmailJob {
  notificationId: string;
  payload: EmailPayload;
}

const MAX_ATTEMPTS = 2;
const activeJobs = new Set<Promise<void>>();

async function safeUpdateNotification(
  notificationId: string,
  data: Parameters<typeof prisma.notification.updateMany>[0]['data'],
): Promise<void> {
  try {
    await prisma.notification.updateMany({
      where: { id: notificationId },
      data,
    });
  } catch (err) {
    logger.warn(
      { notificationId, err: err instanceof Error ? err.message : 'unknown' },
      'Failed to update notification record',
    );
  }
}

async function processEmailJob(job: QueuedEmailJob): Promise<void> {
  let lastErrorMessage = 'Unknown email delivery error';

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const result = await deliverEmailViaTransport(job.payload);
      await safeUpdateNotification(job.notificationId, {
        status: result.status,
        attempts: attempt,
        providerMessageId: result.messageId,
        previewUrl: result.previewUrl ?? null,
        lastError: null,
        sentAt: new Date(),
      });
      return;
    } catch (err) {
      lastErrorMessage = err instanceof Error ? err.message : 'Email transport failure';
      logger.warn(
        { notificationId: job.notificationId, attempt, err: lastErrorMessage },
        'Email delivery attempt failed',
      );
    }
  }

  await safeUpdateNotification(job.notificationId, {
    status: 'FAILED',
    attempts: MAX_ATTEMPTS,
    lastError: lastErrorMessage,
  });
}

export async function enqueueEmailNotification(params: {
  userId: string;
  bookingId?: string;
  type: NotificationType;
  idempotencyKey: string;
  payload: EmailPayload;
}): Promise<void> {
  try {
    const existing = await prisma.notification.findUnique({
      where: { idempotencyKey: params.idempotencyKey },
    });
    if (existing) {
      return;
    }

    const notification = await prisma.notification.create({
      data: {
        userId: params.userId,
        bookingId: params.bookingId ?? null,
        type: params.type,
        recipientEmail: params.payload.to,
        subject: params.payload.subject,
        status: 'PENDING',
        idempotencyKey: params.idempotencyKey,
      },
    });

    const jobPromise = processEmailJob({
      notificationId: notification.id,
      payload: params.payload,
    }).finally(() => {
      activeJobs.delete(jobPromise);
    });

    activeJobs.add(jobPromise);
  } catch (err) {
    logger.error(
      { idempotencyKey: params.idempotencyKey, err: err instanceof Error ? err.message : 'unknown' },
      'Failed to enqueue notification',
    );
  }
}

export async function flushEmailQueue(): Promise<void> {
  while (activeJobs.size > 0) {
    await Promise.allSettled(Array.from(activeJobs));
  }
}
