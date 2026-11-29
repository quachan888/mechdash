export const dynamic = 'force-dynamic';

import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/get-user';
import { toKey, todayKey } from '@/lib/dates';
import { rateSchedule } from '@/lib/pay';
import { auditPaychecks, missingWeeks } from '@/lib/paycheck-audit';
import { serializePaycheck } from '@/lib/paychecks';
import PaychecksClient from './_components/paychecks-client';

export default async function PaychecksPage() {
  const userId = await getCurrentUserId();
  if (!userId) redirect('/login');

  const [paychecks, records, rates] = await Promise.all([
    prisma.paycheck.findMany({ where: { userId }, orderBy: { paycheckDate: 'desc' } }),
    prisma.roRecord.findMany({ where: { userId }, select: { roCompletedDate: true, billedHours: true } }),
    prisma.hourlyRate.findMany({ where: { userId }, orderBy: { effectiveFrom: 'asc' } }),
  ]);

  const checks = paychecks.map(serializePaycheck);
  const ros = records.map((r) => ({ date: toKey(r.roCompletedDate), hours: r.billedHours ?? 0 }));
  const schedule = rateSchedule(rates);
  const rows = auditPaychecks(checks, ros, schedule);
  const missing = missingWeeks(checks, ros, schedule, todayKey());

  return <PaychecksClient rows={rows} missing={missing} />;
}
