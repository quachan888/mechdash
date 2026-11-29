export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/get-user';
import { pdfLines } from '@/lib/pdf-text';
import { parsePaystub } from '@/lib/paystub';

const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Read a pay stub PDF and return the paycheck fields it found. Nothing is saved here:
 * the page fills the paycheck form so the user can check it before saving.
 */
export async function POST(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!file || typeof file === 'string') return NextResponse.json({ error: 'Choose a PDF pay stub.' }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: 'That PDF is over 5 MB.' }, { status: 400 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (String.fromCharCode(...bytes.slice(0, 5)) !== '%PDF-') return NextResponse.json({ error: 'That file is not a PDF.' }, { status: 400 });

  let lines: string[], pages: number;
  try {
    ({ lines, pages } = await pdfLines(bytes));
  } catch {
    return NextResponse.json({ error: 'Could not read that PDF (it may be password-protected or damaged).' }, { status: 422 });
  }
  if (!lines.length) {
    return NextResponse.json({ error: 'This PDF has no text in it (it looks like a scan or photo), so it can\'t be read automatically. Enter the paycheck by hand.' }, { status: 422 });
  }

  const { fields, warnings, found } = parsePaystub(lines);
  if (found < 2 || fields.grossPay == null) {
    return NextResponse.json({ error: 'No pay stub details were found in this PDF. Is it a Paychex pay stub?' }, { status: 422 });
  }
  if (pages > 1) warnings.push(`This PDF has ${pages} pages. Only the first pay stub was read.`);

  const existing = fields.checkNumber
    ? await prisma.paycheck.findFirst({ where: { userId, checkNumber: fields.checkNumber }, select: { id: true, notes: true } })
    : null;

  return NextResponse.json({ fields, warnings, existing });
}
