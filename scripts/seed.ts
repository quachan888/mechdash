import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';

const prisma = new PrismaClient();

async function seedDefaultRate(userId: string) {
  const existingRateCount = await prisma.hourlyRate.count({ where: { userId } });
  if (existingRateCount > 0) {
    return;
  }

  await prisma.hourlyRate.create({
    data: {
      userId,
      rate: 45.0,
      effectiveFrom: new Date('2025-01-01T12:00:00.000Z'),
      effectiveTo: null,
      description: 'Standard rate',
    },
  });
}

async function main() {
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@mechdash.local';
  const envPassword = process.env.ADMIN_PASSWORD;
  const adminPassword =
    envPassword && envPassword !== 'admin123456' ? envPassword : randomBytes(9).toString('base64url');

  const existing = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (existing) {
    await seedDefaultRate(existing.id);
    console.log(`Admin user already exists: ${adminEmail}`);
    console.log('Default admin hourly rate ensured');
    return;
  }

  const hashed = await bcrypt.hash(adminPassword, 10);
  const admin = await prisma.user.create({
    data: {
      email: adminEmail,
      password: hashed,
      name: 'Admin',
      firstName: 'Admin',
      username: 'admin',
      role: 'admin',
      isActive: true,
    },
  });

  await seedDefaultRate(admin.id);

  console.log(`Created admin user: ${adminEmail}`);
  if (adminPassword !== envPassword) console.log(`Generated admin password (change it after first login): ${adminPassword}`);
  console.log('Default admin hourly rate created');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
