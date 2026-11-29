export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/get-user';
import { rateSchedule, rateOn } from '@/lib/pay';
import { fmtKey } from '@/lib/dates';

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

export async function GET(request: Request) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { searchParams } = new URL(request?.url ?? '');
    const make = searchParams?.get?.('make') ?? '';
    const model = searchParams?.get?.('model') ?? '';
    const year = searchParams?.get?.('year') ?? '';
    const dateFrom = searchParams?.get?.('dateFrom') ?? '';
    const dateTo = searchParams?.get?.('dateTo') ?? '';
    const search = searchParams?.get?.('search') ?? '';

    const where: any = { userId };
    if (make) where.vehicleMake = make;
    if (model) where.vehicleModel = model;
    if (year) where.vehicleYear = parseInt(year);
    if (dateFrom || dateTo) {
      where.roCompletedDate = {};
      if (dateFrom) where.roCompletedDate.gte = new Date(`${dateFrom}T00:00:00.000Z`);
      if (dateTo) where.roCompletedDate.lte = new Date(`${dateTo}T23:59:59.999Z`);
    }
    if (search) {
      where.OR = [
        { roNumber: { contains: search, mode: 'insensitive' } },
        { vehicleDescription: { contains: search, mode: 'insensitive' } },
        { customerName: { contains: search, mode: 'insensitive' } },
      ];
    }

    const records = await prisma.roRecord.findMany({ where, orderBy: { roCompletedDate: 'desc' } });
    const rates = await prisma.hourlyRate.findMany({ where: { userId }, orderBy: { effectiveFrom: 'asc' } });

    const totalHours = (records ?? []).reduce((s: number, r: any) => s + (r?.billedHours ?? 0), 0);
    const totalLabor = (records ?? []).reduce((s: number, r: any) => s + (r?.laborSale ?? 0), 0);
    const totalParts = (records ?? []).reduce((s: number, r: any) => s + (r?.partsSale ?? 0), 0);
    const totalSale = (records ?? []).reduce((s: number, r: any) => s + (r?.totalSale ?? 0), 0);

    const schedule = rateSchedule(rates);
    let totalEarnings = 0;
    for (const r of records) {
      totalEarnings += (r.billedHours ?? 0) * rateOn(r.roCompletedDate, schedule);
    }

    const filterText = [make, model, year, dateFrom, dateTo, search].filter(Boolean).join(', ') || 'None';

    const html = `
<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
  body { font-family: 'Helvetica Neue', Arial, sans-serif; padding: 40px; color: #1f3b63; }
  h1 { font-size: 24px; border-bottom: 3px solid #f59e0b; padding-bottom: 8px; }
  .summary { display: flex; gap: 20px; margin: 20px 0; flex-wrap: wrap; }
  .stat { background: #f0f4f8; padding: 15px 20px; border-radius: 8px; min-width: 150px; }
  .stat-label { font-size: 11px; color: #666; text-transform: uppercase; }
  .stat-value { font-size: 22px; font-weight: bold; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 11px; }
  th { background: #1f3b63; color: white; padding: 8px 6px; text-align: left; }
  td { padding: 6px; border-bottom: 1px solid #e0e0e0; }
  tr:nth-child(even) { background: #f8f9fa; }
  .footer { margin-top: 30px; font-size: 10px; color: #999; text-align: center; }
  .filters { font-size: 12px; color: #666; margin-bottom: 10px; }
</style></head><body>
  <style>@media print{@page{margin:12mm}body{padding:0}}</style>
  <h1>Repair Order Summary Report</h1>
  <p class="filters">Filters: ${esc(filterText)}</p>
  <p class="filters">Generated: ${new Date().toLocaleDateString()} | Total Records: ${records?.length ?? 0}</p>
  <div class="summary">
    <div class="stat"><div class="stat-label">Total Hours</div><div class="stat-value">${totalHours?.toFixed?.(1) ?? '0'}</div></div>
    <div class="stat"><div class="stat-label">Total Earnings</div><div class="stat-value">$${totalEarnings?.toLocaleString?.('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) ?? '0.00'}</div></div>
    <div class="stat"><div class="stat-label">Labor Sales</div><div class="stat-value">$${totalLabor?.toLocaleString?.('en-US', { minimumFractionDigits: 2 }) ?? '0.00'}</div></div>
    <div class="stat"><div class="stat-label">Parts Sales</div><div class="stat-value">$${totalParts?.toLocaleString?.('en-US', { minimumFractionDigits: 2 }) ?? '0.00'}</div></div>
    <div class="stat"><div class="stat-label">Total Sales</div><div class="stat-value">$${totalSale?.toLocaleString?.('en-US', { minimumFractionDigits: 2 }) ?? '0.00'}</div></div>
  </div>
  <table>
    <thead><tr>
      <th>Date</th><th>RO #</th><th>Vehicle</th><th>Hours</th><th>Labor $</th><th>Parts $</th><th>Total $</th><th>Customer</th>
    </tr></thead>
    <tbody>
      ${(records ?? []).slice(0, 200).map((r: any) => `<tr>
        <td>${fmtKey(r?.roCompletedDate)}</td>
        <td>${esc(r?.roNumber ?? '')}</td>
        <td>${esc(r?.vehicleDescription ?? '')}</td>
        <td>${r?.billedHours?.toFixed?.(1) ?? '0'}</td>
        <td>$${r?.laborSale?.toFixed?.(2) ?? '0.00'}</td>
        <td>$${r?.partsSale?.toFixed?.(2) ?? '0.00'}</td>
        <td>$${r?.totalSale?.toFixed?.(2) ?? '0.00'}</td>
        <td>${esc(r?.customerName ?? '')}</td>
      </tr>`).join('')}
    </tbody>
  </table>
  ${(records?.length ?? 0) > 200 ? '<p style="font-size:11px;color:#999;">Showing first 200 of ' + (records?.length ?? 0) + ' records</p>' : ''}
  <div class="footer">MechDash \u2022 Mechanic Dashboard Report</div>
<script>window.addEventListener('load',()=>setTimeout(()=>window.print(),300))</script>
</body></html>`;

    return new NextResponse(html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  } catch (err: any) {
    console.error('PDF export error:', err);
    return NextResponse.json({ error: 'PDF export failed' }, { status: 500 });
  }
}
