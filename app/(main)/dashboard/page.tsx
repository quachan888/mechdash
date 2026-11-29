export const dynamic = 'force-dynamic';

import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/get-user';
import { toKey, todayKey } from '@/lib/dates';
import { rateOn, rateSchedule } from '@/lib/pay';
import DashboardClient from './_components/dashboard-client';
import type { DashRo } from './_components/types';

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const [records, rates] = await Promise.all([
    prisma.roRecord.findMany({
      where: { userId: user.id },
      orderBy: { roCompletedDate: 'desc' },
      select: {
        id: true, roNumber: true, roCompletedDate: true, vehicleDescription: true, vehicleMake: true, vehicleModel: true,
        vehicleYear: true, customerName: true, billedHours: true,
        jobLines: { orderBy: { lineNumber: 'asc' }, select: { jobDescription: true, category: true, billedHours: true, laborSale: true } },
      },
    }),
    prisma.hourlyRate.findMany({ where: { userId: user.id }, orderBy: { effectiveFrom: 'asc' } }),
  ]);

  const schedule = rateSchedule(rates);
  const ros: DashRo[] = records.map((r) => {
    const date = toKey(r.roCompletedDate);
    const rate = rateOn(date, schedule);
    const jobs = r.jobLines.length
      ? r.jobLines.map((j) => ({ title: j.jobDescription ?? '', category: j.category ?? '', hours: j.billedHours ?? 0, labor: j.laborSale ?? 0, earned: (j.billedHours ?? 0) * rate }))
      : [{ title: '', category: '', hours: r.billedHours ?? 0, labor: 0, earned: (r.billedHours ?? 0) * rate }];
    const hours = r.billedHours ?? jobs.reduce((s, j) => s + j.hours, 0);
    return {
      id: r.id,
      ro: r.roNumber,
      date,
      vehicle: r.vehicleDescription ?? '',
      make: r.vehicleMake ?? '',
      model: r.vehicleModel ?? '',
      year: r.vehicleYear,
      customer: r.customerName ?? '',
      hours,
      earned: hours * rate,
      jobs,
    };
  });

  return (
    <DashboardClient
      ros={ros}
      today={todayKey()}
      techName={user.name || user.email}
      currentRate={rateOn(todayKey(), schedule)}
    />
  );
}
