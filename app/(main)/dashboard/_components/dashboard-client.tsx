'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Kpi, KpiGrid, Panel, Segmented } from '@/components/kpi';
import { RANGE_PRESETS, fmtKey, monthKey, periodKey, periodLabel, presetRange, weekStart, type Period, type RangePreset } from '@/lib/dates';
import { fmtHours, fmtMoney, fmtMoney0 } from '@/lib/pay';
import EarningsChart from './earnings-chart';
import PeriodTables from './period-tables';
import CategoryDonut from './category-donut';
import WorkCalendar from './work-calendar';
import RoList from './ro-list';
import TopMakesChart from './top-makes-chart';
import TopRosChart from './top-ros-chart';
import type { DashRo, Filter } from './types';

type Range = { preset: RangePreset; from?: string; to?: string };
const STORE_KEY = 'mechdash.dashboard';

function loadPrefs(): { range: Range; period: Period } {
  try {
    const v = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    return { range: v.range?.preset ? v.range : { preset: 'ytd' }, period: v.period || 'month' };
  } catch {
    return { range: { preset: 'ytd' }, period: 'month' };
  }
}

export default function DashboardClient({ ros, today, techName, currentRate }: { ros: DashRo[]; today: string; techName: string; currentRate: number }) {
  const [range, setRange] = useState<Range>({ preset: 'ytd' });
  const [period, setPeriod] = useState<Period>('month');
  const [filter, setFilter] = useState<Filter>(null);

  // Remember the range and chart grouping in this browser.
  useEffect(() => {
    const p = loadPrefs();
    setRange(p.range);
    setPeriod(p.period);
  }, []);
  useEffect(() => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ range, period })); } catch {}
  }, [range, period]);

  const [from, to] = useMemo(() => {
    if (range.preset === 'custom') return [range.from || null, range.to || null];
    return presetRange(range.preset, today);
  }, [range, today]);

  const inRange = useMemo(() => ros.filter((r) => (!from || r.date >= from) && (!to || r.date <= to)), [ros, from, to]);

  const stats = useMemo(() => {
    const totH = inRange.reduce((s, r) => s + r.hours, 0);
    const totE = inRange.reduce((s, r) => s + r.earned, 0);
    const days = new Set(inRange.filter((r) => r.hours > 0).map((r) => r.date)).size;
    const months = new Set(inRange.map((r) => monthKey(r.date))).size;
    const latest = inRange.reduce((m, r) => (r.date > m ? r.date : m), '');
    const wk = latest ? weekStart(latest) : '';
    const mo = latest ? monthKey(latest) : '';
    const sum = (pred: (r: DashRo) => boolean) => inRange.filter(pred).reduce((a, r) => ({ h: a.h + r.hours, e: a.e + r.earned }), { h: 0, e: 0 });
    return { totH, totE, days, months, wk, mo, w: sum((r) => weekStart(r.date) === wk), m: sum((r) => monthKey(r.date) === mo) };
  }, [inRange]);

  const toggleFilter = (k: string, p: Period) => setFilter((f) => (f && f.k === k && f.p === p ? null : { k, p }));
  const listed = useMemo(() => (filter ? inRange.filter((r) => periodKey(r.date, filter.p) === filter.k) : inRange), [inRange, filter]);

  const topMakes = useMemo(() => {
    const agg: Record<string, { count: number; earnings: number }> = {};
    for (const r of inRange) {
      const m = r.make || 'Unknown';
      (agg[m] ??= { count: 0, earnings: 0 }).count++;
      agg[m]!.earnings += r.earned;
    }
    return Object.entries(agg).map(([name, v]) => ({ name, count: v.count, earnings: Math.round(v.earnings) })).sort((a, b) => b.count - a.count).slice(0, 10);
  }, [inRange]);
  const topROs = useMemo(
    () =>
      inRange
        .map((r) => ({ roNumber: r.ro, label: [r.year, r.make, r.model].filter(Boolean).join(' ') || r.ro, hours: r.hours, earnings: r.earned }))
        .sort((a, b) => b.earnings - a.earnings)
        .slice(0, 10),
    [inRange]
  );

  const rangeText = from || to ? `${from ? fmtKey(from) : 'start'} → ${to ? fmtKey(to) : 'today'}` : 'All data';

  return (
    <div className="space-y-5 p-3 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#1b2433] sm:text-2xl">Earnings dashboard</h1>
          <p className="text-[13px] text-slate-500">
            {techName} · current rate {fmtMoney(currentRate)}/hr · {rangeText} · billed hours × your labor rate
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Date range"
            value={range.preset}
            onChange={(e) => {
              const p = e.target.value as RangePreset;
              setFilter(null);
              setRange(p === 'custom' ? { preset: 'custom', from: from ?? '', to: to ?? '' } : { preset: p });
            }}
            className="h-10 rounded-full border bg-white px-4 text-sm"
          >
            {RANGE_PRESETS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
          <input type="date" aria-label="From" value={from ?? ''} onChange={(e) => { setFilter(null); setRange({ preset: 'custom', from: e.target.value, to: to ?? '' }); }} className="h-10 rounded-full border bg-white px-3 text-sm" />
          <span className="text-sm text-slate-500">to</span>
          <input type="date" aria-label="To" value={to ?? ''} onChange={(e) => { setFilter(null); setRange({ preset: 'custom', from: from ?? '', to: e.target.value }); }} className="h-10 rounded-full border bg-white px-3 text-sm" />
        </div>
      </header>

      {!ros.length ? (
        <div className="rounded-lg border-2 border-dashed bg-white p-12 text-center">
          <h2 className="text-lg font-semibold">No repair orders yet</h2>
          <p className="mt-2 text-sm text-slate-500">Tekmetric → Shop Dashboard → My Hours → pick a date range → Download CSV, then upload it.</p>
          <Link href="/upload" className="mt-4 inline-flex h-10 items-center rounded-full bg-[#f5a524] px-5 text-sm font-semibold text-white">Upload CSV</Link>
        </div>
      ) : (
        <>
          <KpiGrid>
            <Kpi big label="Total earned" value={fmtMoney0(stats.totE)} sub={`${fmtHours(stats.totH)} billed hrs`} />
            <Kpi label="Repair orders" value={inRange.length.toLocaleString()} sub={`${fmtMoney0(inRange.length ? stats.totE / inRange.length : 0)} avg per RO`} />
            <Kpi label="Avg per day worked" value={fmtMoney0(stats.days ? stats.totE / stats.days : 0)} sub={`${stats.days} days with billed hours`} />
            <Kpi label="Avg per month" value={fmtMoney0(stats.months ? stats.totE / stats.months : 0)} sub={`${stats.months} months`} />
            <Kpi label="Latest week" value={fmtMoney0(stats.w.e)} sub={stats.wk ? `${fmtHours(stats.w.h)} hrs · wk of ${periodLabel(stats.wk, 'week', true)}` : '—'} />
            <Kpi label="Latest month" value={fmtMoney0(stats.m.e)} sub={stats.mo ? `${fmtHours(stats.m.h)} hrs · ${periodLabel(stats.mo, 'month')}` : '—'} />
          </KpiGrid>

          <Panel>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-medium">Earnings by {period}</h2>
                <p className="text-[13px] text-slate-500">Tap a bar to filter the repair orders below{period === 'day' ? ' · last 60 days shown' : ''}</p>
              </div>
              <Segmented
                label="Group by"
                value={period}
                onChange={(p) => { setPeriod(p); setFilter(null); }}
                options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'year', label: 'Year' }]}
              />
            </div>
            <EarningsChart ros={inRange} period={period} filter={filter} onPick={(k) => toggleFilter(k, period)} />
          </Panel>

          <PeriodTables ros={inRange} filter={filter} onPick={toggleFilter} />

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
            <Panel>
              <h2 className="font-medium">Earnings by job category</h2>
              <p className="mb-3 text-[13px] text-slate-500">Share of billed hours</p>
              <CategoryDonut ros={inRange} />
            </Panel>
            <Panel>
              <WorkCalendar ros={inRange} latest={inRange[0]?.date ?? today} filter={filter} onPick={(k) => toggleFilter(k, 'day')} />
            </Panel>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Panel>
              <h2 className="mb-2 font-medium">Top 10 makes</h2>
              <div className="h-[380px]">{topMakes.length ? <TopMakesChart data={topMakes} /> : null}</div>
            </Panel>
            <Panel>
              <h2 className="mb-2 font-medium">Top 10 biggest ROs</h2>
              <div className="h-[380px]">{topROs.length ? <TopRosChart data={topROs} /> : null}</div>
            </Panel>
          </div>

          <Panel>
            <RoList ros={listed} filter={filter} onClear={() => setFilter(null)} />
          </Panel>

          <p className="pb-4 text-xs text-slate-500">
            {inRange.reduce((s, r) => s + r.jobs.length, 0).toLocaleString()} jobs · {fmtHours(stats.totH)} billed hrs. Pay = billed hours × the labor rate in effect on each RO&apos;s completed date (Settings), including jobs the shop didn&apos;t charge the customer for.
          </p>
        </>
      )}
    </div>
  );
}
