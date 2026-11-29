export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import bcrypt from 'bcryptjs';

/**
 * Public signup is off unless ALLOW_SIGNUP=true. The very first account can always be created,
 * so a fresh install still works. Admins can add users from the Admin page.
 */
export async function POST(request: Request) {
  try {
    const userCount = await prisma.user.count();
    if (process.env.ALLOW_SIGNUP !== 'true' && userCount > 0) {
      return NextResponse.json(
        { error: 'Sign up is turned off. Ask the admin to create your account.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const email = String(body?.email ?? '').trim().toLowerCase();
    const password = String(body?.password ?? '');
    const name = String(body?.name ?? '').trim();

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json({ error: 'Password must be at least 8 characters' }, { status: 400 });
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json({ error: 'Email already registered' }, { status: 409 });
    }

    const hashed = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: { email, password: hashed, name: name || null, role: userCount === 0 ? 'admin' : 'user' },
    });

    await prisma.hourlyRate.create({
      data: {
        rate: 45,
        effectiveFrom: new Date('2025-01-01T12:00:00.000Z'),
        effectiveTo: null,
        description: 'Standard rate',
        userId: user.id,
      },
    });

    return NextResponse.json({ id: user.id, email: user.email, name: user.name });
  } catch (err: any) {
    console.error('Signup error:', err);
    return NextResponse.json({ error: 'Signup failed' }, { status: 500 });
  }
}
