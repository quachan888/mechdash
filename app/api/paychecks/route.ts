export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/get-user';
import { readPaycheckInput, serializePaycheck } from '@/lib/paychecks';

export async function GET() {
  try {
    const userId = await getCurrentUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const paychecks = await prisma.paycheck.findMany({ where: { userId }, orderBy: { paycheckDate: 'desc' } });
    return NextResponse.json({ paychecks: paychecks.map(serializePaycheck) });
  } catch (err: any) {
    console.error('GET /api/paychecks error:', err);
    return NextResponse.json({ error: 'Failed to fetch' }, { status: 500 });
  }
}

/** Create, or update when `id` is given or the check number already exists. */
export async function POST(req: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const body = await req.json();
    const { data, error } = readPaycheckInput(body);
    if (error) return NextResponse.json({ error }, { status: 400 });

    const existing = body?.id
      ? await prisma.paycheck.findFirst({ where: { id: String(body.id), userId } })
      : data.checkNumber
        ? await prisma.paycheck.findFirst({ where: { userId, checkNumber: data.checkNumber } })
        : null;
    if (body?.id && !existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const paycheck = existing
      ? await prisma.paycheck.update({ where: { id: existing.id }, data })
      : await prisma.paycheck.create({ data: { ...data, userId } });
    return NextResponse.json({ paycheck: serializePaycheck(paycheck) });
  } catch (err: any) {
    console.error('POST /api/paychecks error:', err);
    return NextResponse.json({ error: 'Failed to save' }, { status: 500 });
  }
}

/** Update only the note on a check. */
export async function PATCH(req: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const body = await req.json();
    const existing = await prisma.paycheck.findFirst({ where: { id: String(body?.id ?? ''), userId } });
    if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const notes = String(body?.notes ?? '').trim().slice(0, 500) || null;
    const paycheck = await prisma.paycheck.update({ where: { id: existing.id }, data: { notes } });
    return NextResponse.json({ paycheck: serializePaycheck(paycheck) });
  } catch (err: any) {
    console.error('PATCH /api/paychecks error:', err);
    return NextResponse.json({ error: 'Failed to save note' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const id = new URL(req.url).searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });
    const paycheck = await prisma.paycheck.findFirst({ where: { id, userId } });
    if (!paycheck) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    await prisma.paycheck.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('DELETE /api/paychecks error:', err);
    return NextResponse.json({ error: 'Failed to delete' }, { status: 500 });
  }
}

