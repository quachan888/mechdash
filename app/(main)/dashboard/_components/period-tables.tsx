'use client';

import { periodLabel, type Period } from '@/lib/dates';
import { fmtHours, fmtMoney } from '@/lib/pay';
import { Panel } from '@/components/kpi';
import { cn } from '@/lib/utils';
import { groupBy } from './earnings-chart';
import type { DashRo, Filter } from './types';

const TABLES: { p: Period; title: string; sub: string; col: string }[] = [
  { p: 'week', title: 'Weekly hours & earnings', sub: 'Mon–Sun · tap to filter ROs', col: 'Week' },
  { p: 'month', title: 'Monthly hours & earnings', sub: 'Tap to filter ROs', col: 'Month' },
  { p: 'year', title: 'Yearly hours & earnings', sub: 'Tap to filter ROs', col: 'Year' },
];

export default function PeriodTables({ ros, filter, onPick }: { ros: DashRo[]; filter: Filter; onPick: (k: string, p: Period) => void }) {
  const totH = ros.reduce((s, r) => s + r.hours, 0);
  const totE = ros.reduce((s, r) => s + r.earned, 0);
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {TABLES.map(({ p, title, sub, col }) => {
        const rows = groupBy(ros, p).reverse();
        return (
          <Panel key={p}>
            <h2 className="font-medium">{title}</h2>
            <p className="mb-2 text-[13px] text-slate-500">{sub}</p>
            <div className="-mx-1.5 max-h-[360px] overflow-auto">
              <table className="w-full border-collapse text-sm">
                <thead className="sticky top-0 bg-white text-xs text-slate-500">
                  <tr className="[&>th]:border-b [&>th]:px-2.5 [&>th]:py-2 [&>th]:font-semibold">
                    <th className="text-left">{col}</th>
                    <th className="text-right">ROs</th>
                    <th className="text-right">Hours</th>
                    <th className="text-right">Earned</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((g) => {
                    const sel = filter?.p === p && filter.k === g.k;
                    return (
                      <tr
                        key={g.k}
                        onClick={() => onPick(g.k, p)}
                        className={cn('cursor-pointer hover:bg-slate-50 [&>td]:border-b [&>td]:px-2.5 [&>td]:py-2', sel && 'bg-amber-50 hover:bg-amber-50')}
                      >
                        <td className="whitespace-nowrap">{periodLabel(g.k, p, p === 'week')}</td>
                        <td className="text-right tabular-nums">{g.n}</td>
                        <td className="text-right tabular-nums">{fmtHours(g.h)}</td>
                        <td className="text-right font-semibold tabular-nums">{fmtMoney(g.e)}</td>
                      </tr>
                    );
                  })}
                  {p !== 'week' && rows.length > 0 && (
                    <tr className="font-bold [&>td]:border-t-2 [&>td]:px-2.5 [&>td]:py-2">
                      <td>Total</td>
                      <td className="text-right tabular-nums">{ros.length}</td>
                      <td className="text-right tabular-nums">{fmtHours(totH)}</td>
                      <td className="text-right tabular-nums">{fmtMoney(totE)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Panel>
        );
      })}
    </div>
  );
}
