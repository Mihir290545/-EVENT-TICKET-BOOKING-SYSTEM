import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { logger } from '../utils/logger.js';

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'accesstoken',
  'refreshtoken',
  'token',
  'secret',
  'authorization',
  'cookie',
]);

function sanitizeMetadata(input?: Record<string, unknown>): Prisma.InputJsonValue | undefined {
  if (!input) {
    return undefined;
  }
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      clean[key] = '[REDACTED]';
    } else {
      clean[key] = value;
    }
  }
  return clean as Prisma.InputJsonValue;
}

export async function recordAuditLog(params: {
  actorUserId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorUserId: params.actorUserId ?? null,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId ?? null,
        metadata: sanitizeMetadata(params.metadata),
        ipAddress: params.ipAddress ?? null,
      },
    });
  } catch (err) {
    logger.warn(
      { action: params.action, err: err instanceof Error ? err.message : 'unknown' },
      'Failed to persist audit log',
    );
  }
}
