/**
 * Reads a Tekmetric "My Hours" (or similar DMS) CSV into job lines.
 * Pure functions, safe on server and client.
 */
import { parseDateKey, type DateKey } from './dates';
import { parseMoney } from './pay';

export const FIELDS = [
  { key: 'date', label: 'RO completed date', required: true },
  { key: 'ro', label: 'RO number', required: true },
  { key: 'billed', label: 'Billed hours', required: true },
  { key: 'job', label: 'Job title', required: false },
  { key: 'category', label: 'Job category', required: false },
  { key: 'customer', label: 'Customer name', required: false },
  { key: 'customerNumber', label: 'Customer number', required: false },
  { key: 'vehicle', label: 'Vehicle', required: false },
  { key: 'labor', label: 'Labor sales ($)', required: false },
  { key: 'parts', label: 'Parts sales ($)', required: false },
  { key: 'sublet', label: 'Sublet sales ($)', required: false },
] as const;

export type FieldKey = (typeof FIELDS)[number]['key'];
/** Field → column index in the header row. */
export type ColumnMap = Partial<Record<FieldKey, number>>;

/** Tried in order; the first header that matches and isn't already used wins. */
const MATCHERS: Record<FieldKey, ((h: string) => boolean)[]> = {
  date: [(h) => /ro completed/.test(h), (h) => /completed/.test(h) && /date/.test(h), (h) => /^date$/.test(h)],
  ro: [(h) => /repair order (number|#|no)/.test(h), (h) => /^ro ?(#|number|no\.?)$/.test(h), (h) => /^repair order$/.test(h)],
  billed: [(h) => /billed/.test(h), (h) => /^hours$/.test(h)],
  job: [(h) => /^job( title| name| description)?$/.test(h), (h) => /^job/.test(h) && !/date|categ/.test(h)],
  category: [(h) => /category/.test(h)],
  customer: [(h) => /customer name/.test(h), (h) => /^customer$/.test(h), (h) => /cust(omer)? name/.test(h)],
  customerNumber: [(h) => /customer (number|#|no)/.test(h), (h) => /^cust(omer)? ?#$/.test(h)],
  vehicle: [(h) => /vehicle/.test(h) && !/customer/.test(h)],
  labor: [(h) => /labor sale/.test(h), (h) => /^labor( \$)?$/.test(h)],
  parts: [(h) => /parts sale/.test(h), (h) => /^parts( \$)?$/.test(h)],
  sublet: [(h) => /sublet sale/.test(h), (h) => /^sublet( \$)?$/.test(h)],
};

export function parseCsvRows(text: string): string[][] {
  const t = text.replace(/^﻿/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let f = '';
  let q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (q) {
      if (c === '"') {
        if (t[i + 1] === '"') { f += '"'; i++; } else q = false;
      } else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      row.push(f); rows.push(row); row = []; f = '';
    } else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

/** Index of the header row: the first row that mentions billed hours (exports can have a title row). */
export function findHeaderRow(rows: string[][]): number {
  const i = rows.slice(0, 20).findIndex((r) => r.some((c) => /billed|repair order|ro completed/i.test(c)));
  return i < 0 ? 0 : i;
}

export function detectColumns(header: string[]): ColumnMap {
  const H = header.map((h) => h.trim().toLowerCase().replace(/\s+/g, ' '));
  const used = new Set<number>();
  const map: ColumnMap = {};
  for (const f of FIELDS) {
    for (const test of MATCHERS[f.key]) {
      const i = H.findIndex((h, j) => !used.has(j) && test(h));
      if (i >= 0) { map[f.key] = i; used.add(i); break; }
    }
  }
  return map;
}

export function missingRequired(map: ColumnMap): FieldKey[] {
  return FIELDS.filter((f) => f.required && map[f.key] == null).map((f) => f.key);
}

export type JobLineRow = {
  date: DateKey;
  ro: string;
  billed: number;
  job: string;
  category: string;
  customer: string;
  customerNumber: string;
  vehicle: string;
  labor: number;
  parts: number;
  sublet: number;
};

export type ParsedCsv = {
  header: string[];
  map: ColumnMap;
  missing: FieldKey[];
  lines: JobLineRow[];
  totalRows: number;
  skipped: number;
};

/** Parse a whole file. Pass `map` to override auto-detected columns (from the mapping screen). */
export function parseTekmetricCsv(text: string, map?: ColumnMap): ParsedCsv {
  const rows = parseCsvRows(text);
  const hi = findHeaderRow(rows);
  const header = (rows[hi] ?? []).map((h) => h.trim());
  const body = rows.slice(hi + 1).filter((r) => !(r[0]?.trim() === header[0] && r[1]?.trim() === header[1]));
  const m = map && Object.keys(map).length ? map : detectColumns(header);
  const missing = missingRequired(m);
  const lines: JobLineRow[] = [];
  let skipped = 0;
  if (!missing.length) {
    const get = (r: string[], k: FieldKey) => (m[k] != null ? String(r[m[k]!] ?? '').trim() : '');
    for (const r of body) {
      const date = parseDateKey(get(r, 'date'));
      const ro = get(r, 'ro').replace(/^#/, '').replace(/\s+/g, '');
      if (!date || !ro) { skipped++; continue; }
      const category = get(r, 'category');
      lines.push({
        date,
        ro,
        billed: parseMoney(get(r, 'billed')),
        job: get(r, 'job'),
        category: /^no category$/i.test(category) ? '' : category,
        customer: get(r, 'customer'),
        customerNumber: get(r, 'customerNumber'),
        vehicle: get(r, 'vehicle'),
        labor: parseMoney(get(r, 'labor')),
        parts: parseMoney(get(r, 'parts')),
        sublet: parseMoney(get(r, 'sublet')),
      });
    }
  }
  return { header, map: m, missing, lines, totalRows: body.length, skipped };
}
