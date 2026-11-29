#!/usr/bin/env node
/**
 * Reset a Mech Dash login from the server itself (needs shell access to the app container,
 * so it adds no new way in from the web).
 *
 *   docker exec -it mechdash-app node scripts/reset-password.js            # list accounts
 *   docker exec -it mechdash-app node scripts/reset-password.js EMAIL      # set a new random password
 *
 * The new password is printed once. Sign in with it, then change it in Settings.
 */
const { randomBytes } = require('crypto');

if (!process.env.DATABASE_URL) {
  // Same URL the Docker entrypoint builds, so this works inside `docker exec`.
  const pw = encodeURIComponent(process.env.DB_PASSWORD || 'MySecurePassword123');
  process.env.DATABASE_URL = `postgresql://${process.env.DB_USER || 'mechdash'}:${pw}@${process.env.DB_HOST || 'db'}:${process.env.DB_PORT || '5432'}/${process.env.DB_NAME || 'mechdash'}?schema=public`;
}

const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const prisma = new PrismaClient();

(async () => {
  const email = (process.argv[2] || '').trim();
  if (!email) {
    const users = await prisma.user.findMany({ select: { email: true, role: true, isActive: true }, orderBy: { createdAt: 'asc' } });
    if (!users.length) console.log('No accounts yet. Open the app and sign up: the first account becomes admin.');
    for (const u of users) console.log(`${u.email}  (${u.role}${u.isActive ? '' : ', deactivated'})`);
    console.log('\nTo reset one: node scripts/reset-password.js EMAIL');
    return;
  }
  const user = await prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } });
  if (!user) {
    console.error(`No account with email ${email}. Run without an email to list accounts.`);
    process.exitCode = 1;
    return;
  }
  const password = randomBytes(9).toString('base64url');
  await prisma.user.update({ where: { id: user.id }, data: { password: await bcrypt.hash(password, 10), isActive: true } });
  console.log(`New password for ${user.email}: ${password}`);
  console.log('Sign in with it, then change it in Settings → Change Password.');
})()
  .catch((e) => { console.error('Reset failed:', e.message); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
