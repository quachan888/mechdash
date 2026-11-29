import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export type CurrentUser = { id: string; role: string; name: string | null; email: string };

/**
 * Returns the signed-in user, re-checked against the database on every call,
 * so a deactivated or deleted account loses access right away (not when its JWT expires).
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await getServerSession(authOptions);
  const id = (session?.user as { id?: string } | undefined)?.id;
  if (!id) return null;
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, role: true, name: true, email: true, isActive: true },
  });
  if (!user || !user.isActive) return null;
  return { id: user.id, role: user.role, name: user.name, email: user.email };
}

export async function getCurrentUserId(): Promise<string | null> {
  return (await getCurrentUser())?.id ?? null;
}

export async function requireAdminId(): Promise<string | null> {
  const user = await getCurrentUser();
  return user && user.role === 'admin' ? user.id : null;
}
