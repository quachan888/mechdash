export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/get-user';
import { parseCsvRows } from '@/lib/tekmetric-csv';
import { readPaycheckInput } from '@/lib/paychecks';

/**
 * Import paychecks from a CSV (e.g. a Paychex pay history). Recognized headers (any order):
 * check_date, check_no, period_start, period_end, hours, gross, deductions, withholdings, net, notes.
 * A check number that already exists is updated, so re-importing is safe.
 */
const ALIASES: Record<string, string> = {
  check_date: 'paycheckDate', 'check date': 'paycheckDate', date: 'paycheckDate', pay_date: 'paycheckDate', 'pay date': 'paycheckDate',
  check_no: 'checkNumber', 'check #': 'checkNumber', 'check number': 'checkNumber', check_number: 'checkNumber',
  period_start: 'periodStart', 'period start': 'periodStart', 'pay period start': 'periodStart',
  period_end: 'periodEnd', 'period end': 'periodEnd', 'pay period end': 'periodEnd',
  hours: 'hoursReceived', hours_paid: 'hoursReceived', 'hours paid': 'hoursReceived',
  gross: 'grossPay', 'gross pay': 'grossPay', gross_pay: 'grossPay', earnings: 'grossPay',
  deductions: 'deductions', withholdings: 'withholdings', taxes: 'withholdings',
  net: 'netPay', 'net pay': 'netPay', net_pay: 'netPay', notes: 'notes', note: 'notes',
};

export async function POST(req: Request) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { csvText } = await req.json();
    const rows = parseCsvRows(String(csvText ?? ''));
    if (rows.length < 2) return NextResponse.json({ error: 'That file has no paycheck rows.' }, { status: 400 });
    const cols = rows[0]!.map((h) => ALIASES[h.trim().toLowerCase()] ?? null);
    if (!cols.includes('paycheckDate') || !cols.includes('grossPay')) {
      return NextResponse.json({ error: 'The CSV needs at least check_date and gross columns.' }, { status: 400 });
    }

    let created = 0, updated = 0, skipped = 0;
    await prisma.$transaction(async (tx) => {
      for (const r of rows.slice(1)) {
        const o: Record<string, string> = {};
        cols.forEach((c, i) => { if (c) o[c] = r[i] ?? ''; });
        const { data } = readPaycheckInput(o);
        if (!data) { skipped++; continue; }
        const existing = data.checkNumber
          ? await tx.paycheck.findFirst({ where: { userId, checkNumber: data.checkNumber } })
          : await tx.paycheck.findFirst({ where: { userId, paycheckDate: data.paycheckDate, periodStart: data.periodStart } });
        if (existing) {
          await tx.paycheck.update({ where: { id: existing.id }, data: { ...data, notes: data.notes ?? existing.notes } });
          updated++;
        } else {
          await tx.paycheck.create({ data: { ...data, userId } });
          created++;
        }
      }
    }, { timeout: 30000 });
    return NextResponse.json({ created, updated, skipped });
  } catch (err: any) {
    console.error('Paycheck import error:', err);
    return NextResponse.json({ error: 'Import failed. Nothing was saved.' }, { status: 500 });
  }
}
