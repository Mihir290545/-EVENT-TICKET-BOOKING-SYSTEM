import type { Express } from 'express';
import request from 'supertest';
import { prisma } from '../../src/config/prisma.js';
import { flushEmailQueue } from '../../src/jobs/email.queue.js';
import { hashPassword } from '../../src/utils/password.js';
import { signAccessToken } from '../../src/utils/tokens.js';

export async function resetTestDb(): Promise<void> {
  await flushEmailQueue();
  await prisma.$transaction([
    prisma.auditLog.deleteMany(),
    prisma.notification.deleteMany(),
    prisma.ticketInstance.deleteMany(),
    prisma.payment.deleteMany(),
    prisma.booking.deleteMany(),
    prisma.event.deleteMany(),
    prisma.organizer.deleteMany(),
    prisma.passwordResetToken.deleteMany(),
    prisma.refreshToken.deleteMany(),
    prisma.loginSecurity.deleteMany(),
    prisma.user.deleteMany(),
  ]);
}

export async function createTestUser(
  app: Express,
  email = 'user@example.com',
  password = 'Password123',
): Promise<{ id: string; email: string; accessToken: string }> {
  const res = await request(app).post('/api/auth/register').send({
    name: 'Test Customer',
    email,
    password,
  });
  return {
    id: res.body.user.id as string,
    email: res.body.user.email as string,
    accessToken: res.body.accessToken as string,
  };
}

export async function createTestAdmin(
  email = 'admin@vyora.test',
): Promise<{ id: string; email: string; accessToken: string }> {
  const passwordHash = await hashPassword('AdminStrongPass123!');
  const admin = await prisma.user.create({
    data: {
      name: 'Test Admin',
      email: email.toLowerCase(),
      passwordHash,
      role: 'ADMIN',
    },
  });
  const accessToken = signAccessToken({ sub: admin.id, role: admin.role });
  return { id: admin.id, email: admin.email, accessToken };
}
