export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { parseCsv, CsvRow } from '@/lib/csv-parser';
import { parseVehicleDescription } from '@/lib/vehicle-parser';
import { getCurrentUserId } from '@/lib/get-user';
import { parseDateKey, keyToDate } from '@/lib/dates';

interface JobLineInput {
  lineNumber: number;
  jobDescription: string;
  billedHours: number;
  laborSale: number;
  partsSale: number;
  subletSale: number;
  customerName: string;
  customerNumber: string;
}

interface AggregatedRO {
  roNumber: string;
  roCompletedDate: Date;
  vehicleDescription: string;
  customerName: string;
  customerNumber: string;
  lines: JobLineInput[];
}

function findColumn(row: CsvRow, possibleNames: string[]): string {
  for (const name of possibleNames) {
    const keys = Object.keys(row ?? {});
    const found = keys.find(
      (k: string) => k?.toLowerCase?.()?.trim?.() === name?.toLowerCase?.()?.trim?.()
    );
    if (found && row[found]) return row[found] ?? '';
  }
  return '';
}

export async function POST(request: Request) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const csvText = body?.csvText ?? '';
    const fileName = body?.fileName ?? 'upload.csv';
    const overrideDuplicates = Boolean(body?.overrideDuplicates ?? false);

    if (!csvText) {
      return NextResponse.json({ error: 'No CSV data provided' }, { status: 400 });
    }

    const rows = parseCsv(csvText);
    const totalRows = rows?.length ?? 0;

    const roMap = new Map<string, AggregatedRO>();

    let lineCounter = 0;

    for (const row of rows ?? []) {
      const roNum =
        findColumn(row, ['Repair Order Number', 'RO Number', 'RO#', 'Repair Order'])?.trim?.() ?? '';
      const dateStr =
        findColumn(row, ['RO Completed Date', 'Completed Date', 'Date Completed', 'Date'])?.trim?.() ?? '';
      const vehicleDesc =
        findColumn(row, ['Vehicle Description', 'Vehicle', 'Vehicle Desc'])?.trim?.() ?? '';
      const billedHours =
        parseFloat(findColumn(row, ['Billed Hours', 'Hours Billed', 'Hours']) || '0') || 0;
      const laborSale =
        parseFloat(findColumn(row, ['Labor Sale', 'Labor $', 'Labor']) || '0') || 0;
      const partsSale =
        parseFloat(findColumn(row, ['Parts Sale', 'Parts $', 'Parts']) || '0') || 0;
      const subletSale =
        parseFloat(findColumn(row, ['Sublet Sale', 'Sublet $', 'Sublet']) || '0') || 0;
      const custName =
        findColumn(row, ['Customer Name', 'Customer', 'Cust Name'])?.trim?.() ?? '';
      const custNum =
        findColumn(row, ['Customer Number', 'Cust #', 'Customer #', 'Cust Number'])?.trim?.() ?? '';
      const jobDesc = (row['Job'] ?? '').toString().trim();

      if (!roNum || !dateStr) continue;

      const dateKey = parseDateKey(dateStr);
      if (!dateKey) continue;
      const roDate = keyToDate(dateKey); // calendar day stored as 12:00 UTC

      const key = `${roNum}|${vehicleDesc}|${dateKey}`;

      if (!roMap.has(key)) {
        roMap.set(key, {
          roNumber: roNum,
          roCompletedDate: roDate,
          vehicleDescription: vehicleDesc,
          customerName: custName,
          customerNumber: custNum,
          lines: [],
        });
      }

      lineCounter += 1;

      roMap.get(key)!.lines.push({
        lineNumber: lineCounter,
        jobDescription: jobDesc,
        billedHours,
        laborSale,
        partsSale,
        subletSale,
        customerName: custName,
        customerNumber: custNum,
      });

      const current = roMap.get(key)!;
      if (!current.customerName && custName) current.customerName = custName;
      if (!current.customerNumber && custNum) current.customerNumber = custNum;
    }

    let newRecords = 0;
    let duplicates = 0;
    let overwritten = 0;
    let errors = 0;

    for (const [, agg] of roMap) {
      try {
        // Same RO number, same vehicle, same calendar day. Matches rows saved before dates were
        // normalized to 12:00 UTC, and treats a blank vehicle the same as NULL.
        const day = agg.roCompletedDate.toISOString().slice(0, 10);
        const existing = await prisma.roRecord.findFirst({
          where: {
            roNumber: agg.roNumber,
            userId,
            roCompletedDate: { gte: new Date(`${day}T00:00:00.000Z`), lte: new Date(`${day}T23:59:59.999Z`) },
            ...(agg.vehicleDescription
              ? { vehicleDescription: agg.vehicleDescription }
              : { OR: [{ vehicleDescription: null }, { vehicleDescription: '' }] }),
          },
        });

        if (existing && !overrideDuplicates) {
          duplicates++;
          continue;
        }

        if (existing && overrideDuplicates) {
          await prisma.roRecord.delete({
            where: { id: existing.id },
          });
          overwritten++;
        }

        const vehicle = parseVehicleDescription(agg.vehicleDescription);

        const totalBilledHours = agg.lines.reduce((sum, line) => sum + line.billedHours, 0);
        const totalLaborSale = agg.lines.reduce((sum, line) => sum + line.laborSale, 0);
        const totalPartsSale = agg.lines.reduce((sum, line) => sum + line.partsSale, 0);
        const totalSubletSale = agg.lines.reduce((sum, line) => sum + line.subletSale, 0);
        const totalSale = totalLaborSale + totalPartsSale + totalSubletSale;
        const jobDescsStr = agg.lines
          .map((line) => line.jobDescription)
          .filter(Boolean)
          .join(' | ');

        await prisma.roRecord.create({
          data: {
            roNumber: agg.roNumber,
            roCompletedDate: agg.roCompletedDate,
            vehicleYear: vehicle?.year ?? null,
            vehicleMake: vehicle?.make ?? null,
            vehicleModel: vehicle?.model ?? null,
            vehicleTrim: vehicle?.trim ?? null,
            vehicleDescription: agg.vehicleDescription || null,
            billedHours: totalBilledHours,
            laborSale: totalLaborSale,
            partsSale: totalPartsSale,
            subletSale: totalSubletSale,
            customerName: agg.customerName || null,
            customerNumber: agg.customerNumber || null,
            jobDescriptions: jobDescsStr || null,
            totalSale,
            userId,
            jobLines: {
              create: agg.lines.map((line) => {
                const lineTotalSale = line.laborSale + line.partsSale + line.subletSale;

                return {
                  lineNumber: line.lineNumber,
                  jobDescription: line.jobDescription || null,
                  billedHours: line.billedHours,
                  laborSale: line.laborSale,
                  partsSale: line.partsSale,
                  subletSale: line.subletSale,
                  totalSale: lineTotalSale,
                  customerName: line.customerName || null,
                  customerNumber: line.customerNumber || null,
                  roCompletedDate: agg.roCompletedDate,
                };
              }),
            },
          },
        });

        newRecords++;
      } catch (err: any) {
        console.error('Error inserting RO:', err?.message);
        errors++;
      }
    }

    await prisma.uploadHistory.create({
      data: {
        fileName,
        totalRows,
        newRecords,
        duplicates,
        errors,
        status: errors > 0 ? 'completed_with_errors' : 'completed',
        userId,
      },
    });

    return NextResponse.json({ totalRows, newRecords, duplicates, overwritten, errors });
  } catch (err: any) {
    console.error('Upload error:', err);
    return NextResponse.json({ error: err?.message ?? 'Upload failed' }, { status: 500 });
  }
}
