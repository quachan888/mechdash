export const dynamic = 'force-dynamic';

import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/get-user';
import { keyToDate, toKey } from '@/lib/dates';
import { parseTekmetricCsv, FIELDS, type ColumnMap, type JobLineRow } from '@/lib/tekmetric-csv';
import { parseVehicleDescription } from '@/lib/vehicle-parser';

type RoGroup = { ro: string; date: string; vehicle: string; customer: string; customerNumber: string; lines: JobLineRow[] };

const roKey = (ro: string, vehicle: string | null | undefined, day: string) => `${ro}|${(vehicle ?? '').trim()}|${day}`;

export async function POST(request: Request) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json();
    const csvText: string = body?.csvText ?? '';
    const fileName: string = String(body?.fileName ?? 'upload.csv').slice(0, 200);
    const overrideDuplicates = Boolean(body?.overrideDuplicates);
    const mapping: ColumnMap | undefined = body?.mapping && typeof body.mapping === 'object' ? body.mapping : undefined;
    if (!csvText) return NextResponse.json({ error: 'No CSV data provided' }, { status: 400 });

    const parsed = parseTekmetricCsv(csvText, mapping);
    if (parsed.missing.length) {
      // Let the upload screen ask which column is which.
      return NextResponse.json(
        {
          error: 'Some columns could not be matched. Pick them below.',
          needsMapping: true,
          header: parsed.header,
          map: parsed.map,
          missing: parsed.missing,
          fields: FIELDS,
        },
        { status: 422 }
      );
    }

    // One RO = same RO number, vehicle and completed day.
    const groups = new Map<string, RoGroup>();
    for (const l of parsed.lines) {
      const k = roKey(l.ro, l.vehicle, l.date);
      let g = groups.get(k);
      if (!g) {
        g = { ro: l.ro, date: l.date, vehicle: l.vehicle, customer: l.customer, customerNumber: l.customerNumber, lines: [] };
        groups.set(k, g);
      }
      g.lines.push(l);
      if (!g.customer && l.customer) g.customer = l.customer;
      if (!g.customerNumber && l.customerNumber) g.customerNumber = l.customerNumber;
    }

    // Look up what is already saved, in one query per 1,000 RO numbers.
    const roNumbers = Array.from(new Set(Array.from(groups.values()).map((g) => g.ro)));
    const existing = new Map<string, string[]>();
    for (let i = 0; i < roNumbers.length; i += 1000) {
      const found = await prisma.roRecord.findMany({
        where: { userId, roNumber: { in: roNumbers.slice(i, i + 1000) } },
        select: { id: true, roNumber: true, vehicleDescription: true, roCompletedDate: true },
      });
      for (const r of found) {
        const k = roKey(r.roNumber, r.vehicleDescription, toKey(r.roCompletedDate));
        existing.set(k, [...(existing.get(k) ?? []), r.id]);
      }
    }

    let duplicates = 0;
    let overwritten = 0;
    const toDelete: string[] = [];
    const records: any[] = [];
    const jobLines: any[] = [];
    for (const [k, g] of groups) {
      const ids = existing.get(k);
      if (ids && !overrideDuplicates) { duplicates++; continue; }
      if (ids) { toDelete.push(...ids); overwritten++; }

      const id = randomUUID();
      const vehicle = parseVehicleDescription(g.vehicle);
      const sum = (f: 'billed' | 'labor' | 'parts' | 'sublet') => g.lines.reduce((s, l) => s + l[f], 0);
      const labor = sum('labor'), parts = sum('parts'), sublet = sum('sublet');
      const roCompletedDate = keyToDate(g.date);
      records.push({
        id,
        roNumber: g.ro,
        roCompletedDate,
        vehicleYear: vehicle.year,
        vehicleMake: vehicle.make,
        vehicleModel: vehicle.model,
        vehicleTrim: vehicle.trim,
        vehicleDescription: g.vehicle || null,
        billedHours: sum('billed'),
        laborSale: labor,
        partsSale: parts,
        subletSale: sublet,
        totalSale: labor + parts + sublet,
        customerName: g.customer || null,
        customerNumber: g.customerNumber || null,
        jobDescriptions: g.lines.map((l) => l.job).filter(Boolean).join(' | ') || null,
        userId,
      });
      g.lines.forEach((l, n) => {
        jobLines.push({
          roRecordId: id,
          lineNumber: n + 1,
          jobDescription: l.job || null,
          billedHours: l.billed,
          laborSale: l.labor,
          partsSale: l.parts,
          subletSale: l.sublet,
          totalSale: l.labor + l.parts + l.sublet,
          customerName: l.customer || null,
          customerNumber: l.customerNumber || null,
          category: l.category || null,
          roCompletedDate,
        });
      });
    }

    // All or nothing: a failure leaves your existing data untouched.
    await prisma.$transaction(
      async (tx) => {
        if (toDelete.length) await tx.roRecord.deleteMany({ where: { id: { in: toDelete }, userId } });
        for (let i = 0; i < records.length; i += 500) await tx.roRecord.createMany({ data: records.slice(i, i + 500) });
        for (let i = 0; i < jobLines.length; i += 1000) await tx.roJobLine.createMany({ data: jobLines.slice(i, i + 1000) });
        await tx.uploadHistory.create({
          data: { fileName, totalRows: parsed.totalRows, newRecords: records.length, duplicates, errors: parsed.skipped, status: 'completed', userId },
        });
      },
      { timeout: 60000 }
    );

    return NextResponse.json({
      totalRows: parsed.totalRows,
      newRecords: records.length,
      duplicates,
      overwritten,
      errors: parsed.skipped,
      jobLines: jobLines.length,
    });
  } catch (err: any) {
    console.error('Upload error:', err);
    return NextResponse.json({ error: 'Upload failed. Nothing was saved.' }, { status: 500 });
  }
}
