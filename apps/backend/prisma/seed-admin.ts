import dotenv from 'dotenv';
import { prisma } from '../src/config/prisma.js';
import { hashPassword } from '../src/utils/password.js';

dotenv.config();

async function seedAdmin(): Promise<void> {
  const name = process.env.ADMIN_SEED_NAME;
  const email = process.env.ADMIN_SEED_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_SEED_PASSWORD;

  if (!name || !email || !password) {
    throw new Error(
      'ADMIN_SEED_NAME, ADMIN_SEED_EMAIL, and ADMIN_SEED_PASSWORD environment variables are required.',
    );
  }
  if (password.length < 12) {
    throw new Error('ADMIN_SEED_PASSWORD must be at least 12 characters long.');
  }

  const passwordHash = await hashPassword(password);

  const admin = await prisma.user.upsert({
    where: { email },
    update: { name, passwordHash, role: 'ADMIN' },
    create: {
      name,
      email,
      passwordHash,
      role: 'ADMIN',
      loginSecurity: { create: { failedAttempts: 0 } },
    },
  });

  console.log(`Provisioned ADMIN account: ${admin.email} (id: ${admin.id})`);
}

seedAdmin()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
