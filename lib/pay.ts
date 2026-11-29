/**
 * The one place pay math lives. Pay = billed hours × the labor rate in effect on the RO's
 * completed date. A rate starts on its "effective from" day and runs until the next rate starts.
 * Used by server routes and client components alike (no Prisma import here).
 */
import { toKey, type DateKey } from './dates';

export type RateLike = { rate: number; effectiveFrom: Date | string };
export type RateStep = { from: DateKey; rate: number };

/** Normalize and sort rates (oldest first). Rows with the same start day: the later one wins. */
export function rateSchedule(rates: RateLike[] | null | undefined): RateStep[] {
  const steps = (rates ?? [])
    .filter((r) => r && Number.isFinite(Number(r.rate)) && r.effectiveFrom)
    .map((r) => ({ from: toKey(r.effectiveFrom), rate: Number(r.rate) }))
    .sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
  const out: RateStep[] = [];
  for (const s of steps) {
    if (out.length && out[out.length - 1]!.from === s.from) out[out.length - 1] = s;
    else out.push(s);
  }
  return out;
}

/**
 * Rate in effect on a day. Before the first rate starts, the first rate is used (so early ROs
 * are never paid at $0). With no rates at all, returns 0.
 */
export function rateOn(day: Date | string, schedule: RateStep[]): number {
  if (!schedule.length) return 0;
  const k = toKey(day);
  let r = schedule[0]!.rate;
  for (const s of schedule) {
    if (s.from <= k) r = s.rate;
    else break;
  }
  return r;
}

/** Same, straight from raw rate rows (sorts each call; prefer rateSchedule + rateOn in loops). */
export function rateForDate(day: Date | string, rates: RateLike[]): number {
  return rateOn(day, rateSchedule(rates));
}

/** Day each rate ends (the day before the next one starts), or null if it is the current rate. */
export function rateEnds(schedule: RateStep[]): (DateKey | null)[] {
  return schedule.map((_, i) => {
    const next = schedule[i + 1];
    if (!next) return null;
    const d = new Date(`${next.from}T12:00:00.000Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  });
}

export const round2 = (v: number) => Math.round(v * 100) / 100;

/** Parse "$1,234.50", "(12.00)", "1.5 hrs" → number; blanks and junk → 0. */
export function parseMoney(raw: unknown): number {
  let s = String(raw ?? '').trim();
  if (!s) return 0;
  const neg = /^\(.*\)$/.test(s) || /^-/.test(s.replace(/[$\s]/g, ''));
  s = s.replace(/[^0-9.]/g, '');
  const v = parseFloat(s);
  if (!Number.isFinite(v)) return 0;
  return neg ? -v : v;
}

export const fmtMoney = (v: number) =>
  `${v < 0 ? '−' : ''}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const fmtMoney0 = (v: number) => `${v < 0 ? '−' : ''}$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;
export const fmtHours = (v: number) =>
  round2(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
