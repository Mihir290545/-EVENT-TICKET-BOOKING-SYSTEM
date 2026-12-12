import { prisma } from '../config/prisma.js';
import { getRedisClient } from '../config/redis.js';

export const MAX_FAILED_LOGIN_ATTEMPTS = 3;
export const LOGIN_COOLDOWN_MS = 5 * 60 * 1000;

export interface LockStatus {
  isLocked: boolean;
  lockedUntil: Date | null;
  retryAfterSeconds: number;
}

export async function checkLoginLockout(userId: string): Promise<LockStatus> {
  const redis = getRedisClient();
  if (redis) {
    try {
      const lockUntilIso = await redis.get(`vyora:lockout:${userId}`);
      if (lockUntilIso) {
        const lockedUntil = new Date(lockUntilIso);
        const remainingMs = lockedUntil.getTime() - Date.now();
        if (remainingMs > 0) {
          return {
            isLocked: true,
            lockedUntil,
            retryAfterSeconds: Math.ceil(remainingMs / 1000),
          };
        }
      }
    } catch {
      // Fall back to PostgreSQL authoritatively
    }
  }

  const security = await prisma.loginSecurity.findUnique({ where: { userId } });
  if (security?.lockedUntil) {
    const remainingMs = security.lockedUntil.getTime() - Date.now();
    if (remainingMs > 0) {
      return {
        isLocked: true,
        lockedUntil: security.lockedUntil,
        retryAfterSeconds: Math.ceil(remainingMs / 1000),
      };
    }
  }

  return { isLocked: false, lockedUntil: null, retryAfterSeconds: 0 };
}

/**
 * Atomically increments failed login counter inside a PostgreSQL row-lock transaction.
 * Triggers a 5-minute cooldown on the 3rd consecutive failure.
 */
export async function recordFailedLoginAttempt(userId: string): Promise<{
  triggeredCooldown: boolean;
  failedAttempts: number;
  lockedUntil: Date | null;
}> {
  const now = new Date();
  const result = await prisma.$transaction(async (tx) => {
    await tx.loginSecurity.upsert({
      where: { userId },
      create: { userId, failedAttempts: 0 },
      update: {},
    });

    const rows = await tx.$queryRaw<
      Array<{ id: string; failed_attempts: number; locked_until: Date | null }>
    >`SELECT id, failed_attempts, locked_until FROM login_security WHERE user_id = ${userId}::uuid FOR UPDATE`;

    const current = rows[0];
    if (!current) {
      return { triggeredCooldown: false, failedAttempts: 1, lockedUntil: null };
    }

    // If an old lock has already expired, restart failure counter from 0 -> 1
    const lockExpired = current.locked_until !== null && current.locked_until.getTime() <= now.getTime();
    const baseCount = lockExpired ? 0 : current.failed_attempts;
    const nextAttempts = baseCount + 1;
    const shouldLock = nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS;
    const lockedUntil = shouldLock ? new Date(now.getTime() + LOGIN_COOLDOWN_MS) : null;

    await tx.loginSecurity.update({
      where: { id: current.id },
      data: {
        failedAttempts: nextAttempts,
        lastFailedAt: now,
        lockedUntil,
      },
    });

    return {
      triggeredCooldown: shouldLock,
      failedAttempts: nextAttempts,
      lockedUntil,
    };
  });

  const redis = getRedisClient();
  if (redis && result.lockedUntil) {
    try {
      await redis.set(
        `vyora:lockout:${userId}`,
        result.lockedUntil.toISOString(),
        'PX',
        LOGIN_COOLDOWN_MS,
      );
    } catch {
      // PostgreSQL already persisted the authoritative lock
    }
  }

  return result;
}

export async function resetLoginLockout(userId: string): Promise<void> {
  await prisma.loginSecurity.upsert({
    where: { userId },
    create: { userId, failedAttempts: 0, lastFailedAt: null, lockedUntil: null },
    update: { failedAttempts: 0, lastFailedAt: null, lockedUntil: null },
  });

  const redis = getRedisClient();
  if (redis) {
    try {
      await redis.del(`vyora:lockout:${userId}`);
    } catch {
      // Safe no-op on Redis outage
    }
  }
}
