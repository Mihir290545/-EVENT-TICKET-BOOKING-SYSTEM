import crypto from 'node:crypto';
import type { Role } from '@vyora/shared';
import { getEnv } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../errors/AppError.js';
import { enqueueEmailNotification } from '../jobs/email.queue.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { generateOpaqueToken, hashOpaqueToken, signAccessToken } from '../utils/tokens.js';
import { recordAuditLog } from './audit.service.js';
import {
  checkLoginLockout,
  recordFailedLoginAttempt,
  resetLoginLockout,
} from './lockout.service.js';

export interface AuthSessionResult {
  user: {
    id: string;
    name: string;
    email: string;
    role: Role;
    createdAt: Date;
  };
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
}

function toPublicUser(user: {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: Date;
}) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

async function issueSessionTokens(
  user: { id: string; name: string; email: string; role: Role; createdAt: Date },
  context: { ipAddress?: string; userAgent?: string },
): Promise<AuthSessionResult> {
  const env = getEnv();
  const accessToken = signAccessToken({ sub: user.id, role: user.role });
  const refreshToken = generateOpaqueToken(32);
  const refreshTokenHash = hashOpaqueToken(refreshToken);
  const csrfToken = crypto.randomBytes(24).toString('hex');

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: refreshTokenHash,
      expiresAt: new Date(Date.now() + env.JWT_REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000),
      ipAddress: context.ipAddress ?? null,
      userAgent: context.userAgent?.slice(0, 500) ?? null,
    },
  });

  return {
    user: toPublicUser(user),
    accessToken,
    refreshToken,
    csrfToken,
  };
}

export async function registerUser(
  input: { name: string; email: string; password: string },
  context: { ipAddress?: string; userAgent?: string },
): Promise<AuthSessionResult> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
  }

  const passwordHash = await hashPassword(input.password);

  // Public registration always assigns USER role regardless of input
  const user = await prisma.user.create({
    data: {
      name: input.name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: 'USER',
      loginSecurity: {
        create: { failedAttempts: 0 },
      },
    },
  });

  await recordAuditLog({
    actorUserId: user.id,
    action: 'USER_REGISTERED',
    entityType: 'USER',
    entityId: user.id,
    ipAddress: context.ipAddress,
  });

  await enqueueEmailNotification({
    userId: user.id,
    type: 'WELCOME',
    idempotencyKey: `welcome:${user.id}`,
    payload: {
      to: user.email,
      subject: 'Welcome to VYORA — Curated Live Experiences',
      text: `Hello ${user.name},\n\nWelcome to VYORA. Your account is ready to discover and book upcoming concerts, theatre, conferences, and festivals.\n\nWarm regards,\nVYORA`,
      html: `<p>Hello ${user.name},</p><p>Welcome to <strong>VYORA</strong>. Your account is ready to discover and book upcoming events.</p>`,
    },
  });

  return issueSessionTokens(user, context);
}

export async function loginUser(
  input: { email: string; password: string },
  context: { ipAddress?: string; userAgent?: string },
): Promise<AuthSessionResult> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });

  if (!user) {
    // Perform dummy verify to equalize timing against user enumeration
    await verifyPassword(
      '$argon2id$v=19$m=65536,t=3,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      input.password,
    );
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const lockStatus = await checkLoginLockout(user.id);
  if (lockStatus.isLocked) {
    throw new AppError(
      429,
      'LOGIN_COOLDOWN',
      `Too many failed login attempts. Please try again in ${Math.ceil(lockStatus.retryAfterSeconds / 60)} minute(s).`,
      { retryAfterSeconds: lockStatus.retryAfterSeconds },
    );
  }

  const valid = await verifyPassword(user.passwordHash, input.password);
  if (!valid) {
    const attemptResult = await recordFailedLoginAttempt(user.id);
    await recordAuditLog({
      actorUserId: user.id,
      action: attemptResult.triggeredCooldown ? 'LOGIN_COOLDOWN_TRIGGERED' : 'LOGIN_FAILED',
      entityType: 'USER',
      entityId: user.id,
      metadata: { failedAttempts: attemptResult.failedAttempts },
      ipAddress: context.ipAddress,
    });

    if (attemptResult.triggeredCooldown) {
      throw new AppError(
        429,
        'LOGIN_COOLDOWN',
        'Too many failed login attempts. Login is paused for 5 minutes.',
        { retryAfterSeconds: 300 },
      );
    }

    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  await resetLoginLockout(user.id);
  await recordAuditLog({
    actorUserId: user.id,
    action: 'LOGIN_SUCCESS',
    entityType: 'USER',
    entityId: user.id,
    ipAddress: context.ipAddress,
  });

  return issueSessionTokens(user, context);
}

export async function refreshSession(
  rawRefreshToken: string | undefined,
  context: { ipAddress?: string; userAgent?: string },
): Promise<AuthSessionResult> {
  if (!rawRefreshToken) {
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is missing');
  }

  const tokenHash = hashOpaqueToken(rawRefreshToken);
  const existing = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!existing || existing.revokedAt || existing.expiresAt.getTime() <= Date.now()) {
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Session has expired. Please sign in again.');
  }

  // Rotate refresh token atomically
  await prisma.refreshToken.update({
    where: { id: existing.id },
    data: { revokedAt: new Date() },
  });

  return issueSessionTokens(existing.user, context);
}

export async function logoutSession(rawRefreshToken: string | undefined): Promise<void> {
  if (!rawRefreshToken) {
    return;
  }
  const tokenHash = hashOpaqueToken(rawRefreshToken);
  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function getUserProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { loginSecurity: true },
  });
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }
  return {
    ...toPublicUser(user),
    security: {
      failedAttempts: user.loginSecurity?.failedAttempts ?? 0,
      lockedUntil: user.loginSecurity?.lockedUntil ?? null,
    },
  };
}

export async function updateUserProfile(userId: string, name: string) {
  const user = await prisma.user.update({
    where: { id: userId },
    data: { name: name.trim() },
  });
  return toPublicUser(user);
}

export async function requestPasswordReset(email: string, ipAddress?: string): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (!user) {
    return;
  }

  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashOpaqueToken(rawToken);
  const env = getEnv();

  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    },
  });

  await recordAuditLog({
    actorUserId: user.id,
    action: 'PASSWORD_RESET_REQUESTED',
    entityType: 'USER',
    entityId: user.id,
    ipAddress,
  });

  const resetUrl = `${env.FRONTEND_URL}/reset-password?token=${rawToken}`;
  await enqueueEmailNotification({
    userId: user.id,
    type: 'PASSWORD_RESET',
    idempotencyKey: `pwd-reset:${tokenHash.slice(0, 24)}`,
    payload: {
      to: user.email,
      subject: 'VYORA — Password Reset Request',
      text: `Use this one-time link within 30 minutes to reset your password:\n${resetUrl}`,
      html: `<p>Use this one-time link within 30 minutes to reset your password:</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
    },
  });
}

export async function resetPassword(
  rawToken: string,
  newPassword: string,
  ipAddress?: string,
): Promise<void> {
  const tokenHash = hashOpaqueToken(rawToken);
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
  });

  if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) {
    throw new AppError(400, 'INVALID_RESET_TOKEN', 'Reset token is invalid or has expired');
  }

  const passwordHash = await hashPassword(newPassword);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: { passwordHash },
    }),
    prisma.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
    prisma.refreshToken.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
    prisma.loginSecurity.upsert({
      where: { userId: record.userId },
      create: { userId: record.userId, failedAttempts: 0, lockedUntil: null },
      update: { failedAttempts: 0, lockedUntil: null },
    }),
  ]);

  await recordAuditLog({
    actorUserId: record.userId,
    action: 'PASSWORD_RESET_COMPLETED',
    entityType: 'USER',
    entityId: record.userId,
    ipAddress,
  });
}
