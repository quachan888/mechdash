/**
 * Calendar-date helpers. Mech Dash treats every RO / paycheck / rate date as a plain calendar
 * day ("YYYY-MM-DD", a "date key"), never as a moment in time. In the database a day is stored
 * as 12:00 UTC of that day, so its ISO string always starts with the right date in any time zone.
 *
 * All math here works on keys with UTC arithmetic, so results never depend on the server's or
 * the browser's time zone.
 */

export type DateKey = string; // "YYYY-MM-DD"

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => String(n).padStart(2, '0');

export function isDateKey(v: unknown): v is DateKey {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
}

/** Date key of a stored DateTime (or its ISO string). Uses the UTC date, matching how we store days. */
export function toKey(d: Date | string): DateKey {
  if (typeof d === 'string') {
    const m = /^(\d{4}-\d{2}-\d{2})/.exec(d);
    if (m) return m[1]!;
    return new Date(d).toISOString().slice(0, 10);
  }
  return d.toISOString().slice(0, 10);
}

/** The DateTime we store for a calendar day: 12:00 UTC. */
export function keyToDate(key: DateKey): Date {
  return new Date(`${key}T12:00:00.000Z`);
}

/** Today's date key in the given IANA time zone (defaults to the shop's, America/New_York). */
export function todayKey(timeZone = process.env.NEXT_PUBLIC_TZ || 'America/New_York'): DateKey {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

/**
 * Parse a date as Tekmetric and people write it: "11/28/2026", "11/28/26", "2026-11-28",
 * "11/28/2026 4:12 PM", "Nov 28, 2026". Returns a date key or null. Never shifts the day.
 */
export function parseDateKey(raw: unknown): DateKey | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  let m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\b/);
  if (m) {
    let y = Number(m[3]);
    if (y < 100) y += 2000;
    return validKey(y, Number(m[1]), Number(m[2]));
  }
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return validKey(Number(m[1]), Number(m[2]), Number(m[3]));
  m = s.match(/^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/);
  if (m) {
    const mi = MON.findIndex((x) => x.toLowerCase() === m![1]!.toLowerCase());
    if (mi >= 0) return validKey(Number(m[3]), mi + 1, Number(m[2]));
  }
  return null;
}

function validKey(y: number, mo: number, d: number): DateKey | null {
  if (!(y >= 1990 && y <= 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCMonth() !== mo - 1) return null; // e.g. Feb 31
  return `${y}-${pad(mo)}-${pad(d)}`;
}

function utc(key: DateKey): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!));
}
function fromUtc(d: Date): DateKey {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function addDays(key: DateKey, n: number): DateKey {
  const d = utc(key);
  d.setUTCDate(d.getUTCDate() + n);
  return fromUtc(d);
}

/** 0 = Sunday … 6 = Saturday */
export function dayOfWeek(key: DateKey): number {
  return utc(key).getUTCDay();
}

export function daysBetween(a: DateKey, b: DateKey): number {
  return Math.round((utc(b).getTime() - utc(a).getTime()) / 86400000);
}

/** Monday that starts the Mon–Sun week containing the day. */
export function weekStart(key: DateKey): DateKey {
  return addDays(key, -((dayOfWeek(key) + 6) % 7));
}

/** Sunday that starts the Sun–Sat pay period containing the day. */
export function payPeriodStart(key: DateKey): DateKey {
  return addDays(key, -dayOfWeek(key));
}

export const monthKey = (key: DateKey) => key.slice(0, 7); // "YYYY-MM"
export const yearKey = (key: DateKey) => key.slice(0, 4); // "YYYY"
export const startOfMonth = (key: DateKey): DateKey => `${key.slice(0, 7)}-01`;
export const startOfYear = (key: DateKey): DateKey => `${key.slice(0, 4)}-01-01`;
export function endOfMonth(key: DateKey): DateKey {
  const [y, m] = key.split('-').map(Number);
  return fromUtc(new Date(Date.UTC(y!, m!, 0)));
}
export function addMonths(key: DateKey, n: number): DateKey {
  const [y, m] = key.split('-').map(Number);
  return fromUtc(new Date(Date.UTC(y!, m! - 1 + n, 1)));
}

export type Period = 'day' | 'week' | 'month' | 'year';

/** Group key for a day: the day, Monday of its week, "YYYY-MM", or "YYYY". */
export function periodKey(key: DateKey, p: Period): string {
  if (p === 'day') return key;
  if (p === 'week') return weekStart(key);
  if (p === 'month') return monthKey(key);
  return yearKey(key);
}

/** "11/28/2026" */
export function fmtKey(key: Date | string | null | undefined): string {
  if (!key) return '';
  const k = toKey(key);
  return `${k.slice(5, 7)}/${k.slice(8, 10)}/${k.slice(0, 4)}`;
}

/** "Nov 28" */
export function fmtShort(key: DateKey): string {
  return `${MON[Number(key.slice(5, 7)) - 1]} ${Number(key.slice(8, 10))}`;
}

/** Human label for a period key. */
export function periodLabel(k: string, p: Period, short = false): string {
  if (p === 'year') return k;
  if (p === 'month') {
    const name = MON[Number(k.slice(5, 7)) - 1]!;
    return short ? name : `${name} ${k.slice(0, 4)}`;
  }
  if (p === 'day') {
    if (short) return fmtShort(k);
    const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dayOfWeek(k)];
    return `${wd}, ${fmtShort(k)}, ${k.slice(0, 4)}`;
  }
  const end = addDays(k, 6);
  return short ? fmtShort(k) : `${fmtShort(k)} – ${fmtShort(end)}, ${end.slice(0, 4)}`;
}

export const MONTH_NAMES = MON;

export type RangePreset = 'all' | 'today' | 'this_week' | 'last_week' | 'this_month' | 'last_month' | 'last30' | 'last90' | 'ytd' | 'last_year' | 'custom';

export const RANGE_PRESETS: { value: RangePreset; label: string }[] = [
  { value: 'all', label: 'All data' },
  { value: 'ytd', label: 'Year to date' },
  { value: 'this_month', label: 'This month' },
  { value: 'last_month', label: 'Last month' },
  { value: 'this_week', label: 'This week' },
  { value: 'last_week', label: 'Last week' },
  { value: 'today', label: 'Today' },
  { value: 'last30', label: 'Last 30 days' },
  { value: 'last90', label: 'Last 90 days' },
  { value: 'last_year', label: 'Last year' },
  { value: 'custom', label: 'Custom…' },
];

/** [from, to] date keys for a preset, relative to `today`. "all" and "custom" return nulls. */
export function presetRange(p: RangePreset, today: DateKey): [DateKey | null, DateKey | null] {
  switch (p) {
    case 'today': return [today, today];
    case 'this_week': return [weekStart(today), addDays(weekStart(today), 6)];
    case 'last_week': { const s = addDays(weekStart(today), -7); return [s, addDays(s, 6)]; }
    case 'this_month': return [startOfMonth(today), today];
    case 'last_month': { const s = addMonths(today, -1); return [s, endOfMonth(s)]; }
    case 'last30': return [addDays(today, -29), today];
    case 'last90': return [addDays(today, -89), today];
    case 'ytd': return [startOfYear(today), today];
    case 'last_year': { const y = Number(today.slice(0, 4)) - 1; return [`${y}-01-01`, `${y}-12-31`]; }
    default: return [null, null];
  }
}
