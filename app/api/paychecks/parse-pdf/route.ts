export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/get-user';
import { toKey } from '@/lib/dates';
import { pdfPages } from '@/lib/pdf-text';
import { parsePaystubs, type PaystubFields } from '@/lib/paystub';

const MAX_BYTES = 15 * 1024 * 1024;
const MAX_PAGES = 60;

/**
 * Read a pay stub PDF (one stub or many, one per page) and return the paycheck fields of each.
 * Nothing is saved here: the page shows them for review first.
 */
export async function POST(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!file || typeof file === 'string') return NextResponse.json({ error: 'Choose a PDF pay stub.' }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: 'That PDF is over 15 MB.' }, { status: 400 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (String.fromCharCode(...bytes.slice(0, 5)) !== '%PDF-') return NextResponse.json({ error: 'That file is not a PDF.' }, { status: 400 });

  let pages: string[][], total: number;
  try {
    ({ pages, total } = await pdfPages(bytes, MAX_PAGES));
  } catch {
    return NextResponse.json({ error: 'Could not read that PDF (it may be password-protected or damaged).' }, { status: 422 });
  }
  if (!pages.some((p) => p.length)) {
    return NextResponse.json({ error: 'This PDF has no text in it (it looks like a scan or photo), so it can\'t be read automatically. Enter the paycheck by hand.' }, { status: 422 });
  }

  const { stubs, skipped } = parsePaystubs(pages);
  if (!stubs.length) return NextResponse.json({ error: 'No pay stub details were found in this PDF. Is it a Paychex pay stub?' }, { status: 422 });

  const numbers = stubs.map((s) => s.fields.checkNumber).filter((n): n is string => !!n);
  const existing = numbers.length
    ? await prisma.paycheck.findMany({ where: { userId, checkNumber: { in: numbers } } })
    : [];
  const byNumber = new Map(existing.map((p) => [p.checkNumber, p]));

  const notes: string[] = [];
  if (total > MAX_PAGES) notes.push(`Only the first ${MAX_PAGES} of ${total} pages were read.`);
  if (skipped) notes.push(`${skipped} page${skipped > 1 ? 's' : ''} had no new pay stub (blank, repeated or unreadable).`);

  return NextResponse.json({
    notes,
    stubs: stubs.map((s) => {
      const p = s.fields.checkNumber ? byNumber.get(s.fields.checkNumber) : undefined;
      return {
        page: s.page,
        fields: s.fields,
        warnings: s.warnings,
        existing: p ? { id: p.id, notes: p.notes, same: sameAs(s.fields, p) } : null,
      };
    }),
  });
}

/** True when the stub matches what is already saved for that check. */
function sameAs(f: PaystubFields, p: { paycheckDate: Date; periodStart: Date; periodEnd: Date; hoursReceived: number; grossPay: number; deductions: number; withholdings: number; netPay: number }) {
  const eq = (a: number | undefined, b: number) => a == null || Math.abs(a - b) < 0.005;
  return (
    (!f.paycheckDate || f.paycheckDate === toKey(p.paycheckDate)) &&
    (!f.periodStart || f.periodStart === toKey(p.periodStart)) &&
    (!f.periodEnd || f.periodEnd === toKey(p.periodEnd)) &&
    eq(f.hoursReceived, p.hoursReceived) && eq(f.grossPay, p.grossPay) && eq(f.deductions, p.deductions) &&
    eq(f.withholdings, p.withholdings) && eq(f.netPay, p.netPay)
  );
}
