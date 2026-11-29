/**
 * Paycheck audit: compares what each check paid with what Tekmetric says you earned in that pay
 * period (billed hours on ROs completed inside the period × the rate in effect on each RO's day).
 */
import { addDays, payPeriodStart, toKey, type DateKey } from './dates';
import { rateOn, round2, type RateStep } from './pay';

export type PaycheckIn = {
  id: string;
  paycheckDate: string;
  checkNumber: string | null;
  periodStart: string;
  periodEnd: string;
  hoursReceived: number;
  grossPay: number;
  deductions: number;
  withholdings: number;
  netPay: number;
  notes: string | null;
};

export type AuditStatus = 'under' | 'over' | 'ok' | 'na';

export type AuditRow = PaycheckIn & {
  checkDay: DateKey;
  start: DateKey;
  end: DateKey;
  tekHours: number;
  diffHours: number;
  expected: number; // "should be"
  diff: number; // gross − expected
  avgRate: number; // gross ÷ hours paid
  status: AuditStatus;
  covered: boolean; // Tekmetric data covers this period
};

/** Within $1 counts as a match (rounding on the check). */
export const MATCH_TOLERANCE = 1;

export function auditPaychecks(
  paychecks: PaycheckIn[],
  ros: { date: DateKey; hours: number }[],
  schedule: RateStep[]
): AuditRow[] {
  const sorted = ros.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const first = sorted[0]?.date;
  const last = sorted[sorted.length - 1]?.date;
  return paychecks
    .map((p) => {
      const start = toKey(p.periodStart);
      const end = toKey(p.periodEnd);
      let tekHours = 0;
      let expected = 0;
      for (const r of sorted) {
        if (r.date < start) continue;
        if (r.date > end) break;
        tekHours += r.hours;
        expected += r.hours * rateOn(r.date, schedule);
      }
      const covered = !!first && !!last && start >= first && start <= last;
      const diff = round2(p.grossPay - expected);
      const status: AuditStatus = !covered ? 'na' : Math.abs(diff) < MATCH_TOLERANCE ? 'ok' : diff > 0 ? 'over' : 'under';
      return {
        ...p,
        checkDay: toKey(p.paycheckDate),
        start,
        end,
        tekHours: round2(tekHours),
        diffHours: round2(p.hoursReceived - tekHours),
        expected: round2(expected),
        diff,
        avgRate: p.hoursReceived ? p.grossPay / p.hoursReceived : 0,
        status,
        covered,
      };
    })
    .sort((a, b) => (a.checkDay < b.checkDay ? 1 : a.checkDay > b.checkDay ? -1 : 0));
}

export function auditTotals(rows: AuditRow[]) {
  const c = rows.filter((r) => r.covered);
  const under = c.filter((r) => r.status === 'under');
  const over = c.filter((r) => r.status === 'over');
  return {
    checks: rows.length,
    gross: rows.reduce((s, r) => s + r.grossPay, 0),
    net: rows.reduce((s, r) => s + r.netPay, 0),
    expected: c.reduce((s, r) => s + r.expected, 0),
    tekHours: c.reduce((s, r) => s + r.tekHours, 0),
    paidHours: rows.reduce((s, r) => s + r.hoursReceived, 0),
    underCount: under.length,
    underTotal: under.reduce((s, r) => s + r.diff, 0),
    overCount: over.length,
    overTotal: over.reduce((s, r) => s + r.diff, 0),
    balance: c.reduce((s, r) => s + r.diff, 0), // > 0 paid more than Tekmetric overall
  };
}

export type MissingWeek = {
  start: DateKey; // Sunday
  end: DateKey; // Saturday
  checkDay: DateKey; // the Friday after, when the check usually comes
  tekHours: number;
  expected: number;
  upcoming: boolean; // the check isn't due yet
};

/**
 * Sun–Sat pay weeks that have Tekmetric billed hours but no logged paycheck covering them,
 * newest first. A week counts as covered when any paycheck's pay period overlaps it.
 */
export function missingWeeks(
  paychecks: { periodStart: string; periodEnd: string }[],
  ros: { date: DateKey; hours: number }[],
  schedule: RateStep[],
  today: DateKey
): MissingWeek[] {
  const weeks = new Map<DateKey, { h: number; e: number }>();
  for (const r of ros) {
    if (!(r.hours > 0)) continue;
    const w = payPeriodStart(r.date);
    const v = weeks.get(w) ?? { h: 0, e: 0 };
    v.h += r.hours;
    v.e += r.hours * rateOn(r.date, schedule);
    weeks.set(w, v);
  }
  const periods = paychecks.map((p) => [toKey(p.periodStart), toKey(p.periodEnd)] as const);
  const out: MissingWeek[] = [];
  for (const [start, v] of weeks) {
    const end = addDays(start, 6);
    if (periods.some(([a, b]) => a <= end && b >= start)) continue;
    const checkDay = addDays(end, 6);
    out.push({ start, end, checkDay, tekHours: round2(v.h), expected: round2(v.e), upcoming: checkDay > today });
  }
  return out.sort((a, b) => (a.start < b.start ? 1 : -1));
}
