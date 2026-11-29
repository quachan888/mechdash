import { parseDateKey, type DateKey } from './dates';
import { round2 } from './pay';

/** Fields read from a pay stub. Anything not found is left out. */
export type PaystubFields = {
  paycheckDate?: DateKey;
  checkNumber?: string;
  periodStart?: DateKey;
  periodEnd?: DateKey;
  hoursReceived?: number;
  grossPay?: number;
  withholdings?: number;
  deductions?: number;
  netPay?: number;
};
export type PaystubResult = { fields: PaystubFields; warnings: string[]; found: number };

const DATE = String.raw`(\d{1,2}/\d{1,2}/\d{2,4})`;
const NUM = /-?\(?\$?\d[\d,]*\.?\d*\)?/g;

/** Numbers on a line after a label, e.g. "Gross Earnings 2928.75 134367.25" -> [2928.75, 134367.25]. */
function numbersAfter(line: string, label: RegExp): number[] {
  const m = label.exec(line);
  if (!m) return [];
  const rest = line.slice(m.index + m[0].length);
  return (rest.match(NUM) ?? []).map((s) => {
    const neg = s.includes('(') || s.startsWith('-');
    const v = Number(s.replace(/[()$,\-]/g, ''));
    return neg ? -v : v;
  }).filter((v) => Number.isFinite(v));
}

/**
 * Read a Paychex-style pay stub from its text lines (one printed row per line).
 * "Current" amounts are the first number on a row; YTD is the last. A row with only one
 * number has no current amount (only YTD), so it counts as 0 and gets a warning.
 */
export function parsePaystub(lines: string[]): PaystubResult {
  const L = lines.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const f: PaystubFields = {};
  const warnings: string[] = [];

  const current = (label: RegExp, name: string): number | undefined => {
    const line = L.find((l) => label.test(l) && numbersAfter(l, label).length);
    if (!line) return undefined;
    const n = numbersAfter(line, label);
    if (n.length === 1) {
      warnings.push(`${name}: only a year-to-date amount was found, so this check's amount was set to 0.`);
      return 0;
    }
    return round2(n[0]!);
  };

  for (const l of L) {
    let m: RegExpExecArray | null;
    if (!f.periodStart && (m = new RegExp(String.raw`Pay Period:?\s*${DATE}\s*(?:to|-|–)\s*${DATE}`, 'i').exec(l))) {
      f.periodStart = parseDateKey(m[1]) ?? undefined;
      f.periodEnd = parseDateKey(m[2]) ?? undefined;
    }
    if (!f.paycheckDate && (m = new RegExp(String.raw`Check Date:?\s*${DATE}`, 'i').exec(l))) f.paycheckDate = parseDateKey(m[1]) ?? undefined;
    if (!f.checkNumber && (m = /Check\s*(?:#|No\.?|Number):?\s*(\d+)/i.exec(l))) f.checkNumber = m[1];
  }

  f.hoursReceived = current(/Total Hours\b/i, 'Hours') ?? current(/Total Hrs Worked\b/i, 'Hours');
  f.grossPay = current(/Gross (?:Earnings|Pay)\b/i, 'Gross');

  // "TOTAL" rows: the first after the WITHHOLDING header is taxes, the first after DEDUCTIONS is deductions.
  const pick = (line: string, name: string) => {
    const n = numbersAfter(line, /^TOTAL\b/i);
    if (!n.length) return undefined;
    if (n.length === 1) {
      warnings.push(`${name}: only a year-to-date amount was found, so this check's amount was set to 0.`);
      return 0;
    }
    return round2(n[0]!);
  };
  const totalAfter = (header: RegExp, name: string) => {
    const start = L.findIndex((l) => header.test(l));
    if (start < 0) return undefined;
    const i = L.findIndex((l, j) => j > start && /^TOTAL\b/i.test(l));
    return i < 0 ? undefined : pick(L[i]!, name);
  };
  f.withholdings = totalAfter(/\bWITHHOLDINGS?\b/i, 'Withholdings');
  f.deductions = totalAfter(/\bDEDUCTIONS\b/i, 'Deductions');

  // "NET PAY 2135.20 101858.66" (skip "NET PAY ALLOCATIONS" and header-only rows).
  f.netPay = current(/\bNET PAY\b(?! ALLOCATIONS)/i, 'Net pay');

  for (const k of Object.keys(f) as (keyof PaystubFields)[]) if (f[k] === undefined) delete f[k];

  if (f.grossPay != null && f.netPay != null && f.withholdings != null && f.deductions != null) {
    const gap = round2(f.grossPay - f.withholdings - f.deductions - f.netPay);
    if (Math.abs(gap) >= 0.01) warnings.push(`Gross − withholdings − deductions is off from net pay by ${gap.toFixed(2)}. Double-check the amounts.`);
  }
  return { fields: f, warnings, found: Object.keys(f).length };
}

/**
 * Read every pay stub in a PDF (one array of text rows per page). A page with a "Check Date"
 * starts a new stub; a page without one is treated as the rest of the stub before it.
 * Stubs without a gross amount are dropped, and a check number seen twice is kept once.
 */
export function parsePaystubs(pages: string[][]): { stubs: (PaystubResult & { page: number })[]; skipped: number } {
  const groups: { page: number; lines: string[] }[] = [];
  pages.forEach((lines, i) => {
    const starts = lines.some((l) => /Check Date/i.test(l));
    if (starts || !groups.length) groups.push({ page: i + 1, lines: [...lines] });
    else groups[groups.length - 1]!.lines.push(...lines);
  });
  const seen = new Set<string>();
  const stubs: (PaystubResult & { page: number })[] = [];
  let skipped = 0;
  for (const g of groups) {
    const r = parsePaystub(g.lines);
    const dup = r.fields.checkNumber != null && seen.has(r.fields.checkNumber);
    if (r.found < 2 || r.fields.grossPay == null || dup) { skipped++; continue; }
    if (r.fields.checkNumber) seen.add(r.fields.checkNumber);
    stubs.push({ ...r, page: g.page });
  }
  return { stubs, skipped };
}
