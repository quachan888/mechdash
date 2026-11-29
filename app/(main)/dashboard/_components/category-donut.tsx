'use client';

import { useMemo } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import { fmtHours, fmtMoney0 } from '@/lib/pay';
import type { DashRo } from './types';

const COLORS = ['#1f3b63', '#f5a524', '#4f7cc4', '#f7c873', '#9fb3cf'];

export default function CategoryDonut({ ros }: { ros: DashRo[] }) {
  const { slices, total } = useMemo(() => {
    const h: Record<string, { h: number; e: number }> = {};
    let total = 0;
    for (const r of ros)
      for (const j of r.jobs) {
        const k = !j.category || /^no cat/i.test(j.category) ? 'Uncategorized' : j.category;
        (h[k] ??= { h: 0, e: 0 }).h += j.hours;
        h[k]!.e += j.earned;
        total += j.hours;
      }
    let L = Object.entries(h).map(([name, v]) => ({ name, ...v })).sort((a, b) => b.h - a.h);
    if (L.length > 5) {
      const rest = L.slice(4);
      L = [...L.slice(0, 4), { name: 'Everything else', h: rest.reduce((s, x) => s + x.h, 0), e: rest.reduce((s, x) => s + x.e, 0) }];
    }
    return { slices: L, total };
  }, [ros]);

  if (!total) return <p className="text-sm text-slate-500">No billed hours in this range. Categories come from the &ldquo;Category Name&rdquo; column of new uploads.</p>;
  const top = slices[0]!;
  return (
    <div className="grid grid-cols-1 items-center gap-5 sm:grid-cols-[150px_minmax(0,1fr)]">
      <div className="relative mx-auto h-[150px] w-[150px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={slices} dataKey="h" nameKey="name" innerRadius={52} outerRadius={72} startAngle={90} endAngle={-270} stroke="none" isAnimationActive={false}>
              {slices.map((s, i) => <Cell key={s.name} fill={COLORS[i % COLORS.length]} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <div className="text-lg font-semibold">{Math.round((top.h / total) * 100)}%</div>
          <div className="max-w-[90px] truncate text-[10px] text-slate-500">{top.name}</div>
        </div>
      </div>
      <div>
        {slices.map((s, i) => (
          <div key={s.name} className="flex items-center gap-2.5 border-b py-1.5 text-[13px] last:border-b-0">
            <span className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
            <span className="flex-1 truncate">{s.name}</span>
            <span className="whitespace-nowrap tabular-nums text-slate-500">{fmtHours(s.h)} h · {fmtMoney0(s.e)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
