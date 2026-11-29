import { addDays, keyToDate, parseDateKey, payPeriodStart } from './dates';
import { parseMoney } from './pay';

export function serializePaycheck(p: any) {
  return {
    id: p.id,
    paycheckDate: p.paycheckDate.toISOString(),
    checkNumber: p.checkNumber ?? null,
    periodStart: p.periodStart.toISOString(),
    periodEnd: p.periodEnd.toISOString(),
    hoursReceived: p.hoursReceived,
    grossPay: p.grossPay,
    deductions: p.deductions,
    withholdings: p.withholdings,
    netPay: p.netPay,
    notes: p.notes ?? null,
  };
}

/** Validate a paycheck from a form or CSV row. Pay period defaults to the Sun–Sat week before the check. */
export function readPaycheckInput(b: any): { data?: any; error?: string } {
  const check = parseDateKey(b?.paycheckDate);
  if (!check) return { error: 'A valid check date is required' };
  const start = parseDateKey(b?.periodStart) ?? payPeriodStart(addDays(check, -7));
  const end = parseDateKey(b?.periodEnd) ?? addDays(start, 6);
  if (end < start) return { error: 'Pay period end must be after its start' };
  const gross = parseMoney(b?.grossPay);
  const hours = parseMoney(b?.hoursReceived);
  return {
    data: {
      paycheckDate: keyToDate(check),
      checkNumber: String(b?.checkNumber ?? '').trim() || null,
      periodStart: keyToDate(start),
      periodEnd: keyToDate(end),
      hoursReceived: hours,
      grossPay: gross,
      deductions: parseMoney(b?.deductions),
      withholdings: parseMoney(b?.withholdings),
      netPay: parseMoney(b?.netPay),
      notes: b?.notes == null ? null : String(b.notes).trim().slice(0, 500) || null,
    },
  };
}
