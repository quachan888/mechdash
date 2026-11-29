'use client';

import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { periodKey, periodLabel, type Period } from '@/lib/dates';
import { fmtHours, fmtMoney } from '@/lib/pay';
import type { DashRo, Filter } from './types';

export function groupBy(ros: DashRo[], p: Period) {
  const g = new Map<string, { k: string; h: number; e: number; n: number }>();
  for (const r of ros) {
    const k = periodKey(r.date, p);
    const o = g.get(k) ?? { k, h: 0, e: 0, n: 0 };
    o.h += r.hours;
    o.e += r.earned;
    o.n += 1;
    g.set(k, o);
  }
  return Array.from(g.values()).sort((a, b) => (a.k < b.k ? -1 : 1));
}

export default function EarningsChart({ ros, period, filter, onPick }: { ros: DashRo[]; period: Period; filter: Filter; onPick: (k: string) => void }) {
  const data = useMemo(() => {
    let G = groupBy(ros, period);
    if (period === 'day') G = G.slice(-60);
    return G.map((g) => ({ ...g, label: periodLabel(g.k, period, true) }));
  }, [ros, period]);
  const best = data.reduce<(typeof data)[number] | null>((a, b) => (!a || b.e > a.e ? b : a), null);

  if (!data.length) return <div className="grid h-[300px] place-items-center text-sm text-slate-500">No completed ROs in this date range.</div>;
  return (
    <>
      {best && (
        <p className="-mt-2 mb-2 text-[13px] text-slate-500">
          {data.length} {period}s · best: {periodLabel(best.k, period)} at {fmtMoney(best.e)}
        </p>
      )}
      <div className="h-[300px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
            onClick={(s: any) => s?.activePayload?.[0] && onPick(s.activePayload[0].payload.k)}
          >
            <CartesianGrid stroke="#e8ebf0" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#7a8496' }} tickLine={false} axisLine={false} minTickGap={12} />
            <YAxis
              tick={{ fontSize: 12, fill: '#7a8496' }}
              tickLine={false}
              axisLine={false}
              width={56}
              tickFormatter={(v) => (v >= 1000 ? `$${v / 1000}k` : `$${v}`)}
            />
            <Tooltip
              cursor={{ fill: 'rgba(31,59,99,0.06)' }}
              content={({ active, payload }: any) => {
                const g = payload?.[0]?.payload;
                if (!active || !g) return null;
                return (
                  <div className="rounded bg-[#1f3b63] px-2.5 py-1.5 text-xs text-white">
                    {periodLabel(g.k, period)} · {fmtMoney(g.e)} · {fmtHours(g.h)} hrs · {g.n} ROs
                  </div>
                );
              }}
            />
            <Bar dataKey="e" radius={[3, 3, 0, 0]} className="cursor-pointer">
              {data.map((g, i) => (
                <Cell key={g.k} fill={(filter && filter.p === period && filter.k === g.k) || i === data.length - 1 ? '#f5a524' : '#1f3b63'} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}
