'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { MONTH_NAMES, addMonths, dayOfWeek, endOfMonth, startOfMonth } from '@/lib/dates';
import { fmtHours, fmtMoney, fmtMoney0 } from '@/lib/pay';
import { cn } from '@/lib/utils';
import type { DashRo, Filter } from './types';

export default function WorkCalendar({ ros, latest, filter, onPick }: { ros: DashRo[]; latest: string; filter: Filter; onPick: (day: string) => void }) {
  const [month, setMonth] = useState(startOfMonth(latest));
  useEffect(() => setMonth(startOfMonth(latest)), [latest]);

  const byDay = useMemo(() => {
    const m: Record<string, { h: number; e: number }> = {};
    for (const r of ros)
      if (r.date.startsWith(month.slice(0, 7))) {
        (m[r.date] ??= { h: 0, e: 0 }).h += r.hours;
        m[r.date]!.e += r.earned;
      }
    return m;
  }, [ros, month]);

  const total = Object.values(byDay).reduce((s, v) => s + v.e, 0);
  const lead = (dayOfWeek(month) + 6) % 7; // Monday first
  const days = Number(endOfMonth(month).slice(8, 10));

  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-medium">
            {MONTH_NAMES[Number(month.slice(5, 7)) - 1]} {month.slice(0, 4)} · {fmtMoney0(total)}
          </h2>
          <p className="text-[13px] text-slate-500">Navy = days with completed ROs · tap a day</p>
        </div>
        <div className="flex gap-1.5">
          <button aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))} className="grid h-9 w-9 place-items-center rounded-full border"><ChevronLeft className="h-4 w-4" /></button>
          <button aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))} className="grid h-9 w-9 place-items-center rounded-full border"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => <div key={d} className="py-0.5 text-[11px] font-semibold text-slate-500">{d}</div>)}
        {Array.from({ length: lead }, (_, i) => <div key={`b${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const k = `${month.slice(0, 8)}${String(i + 1).padStart(2, '0')}`;
          const v = byDay[k];
          const sel = filter?.p === 'day' && filter.k === k;
          return (
            <button
              key={k}
              disabled={!v}
              title={v ? `${fmtHours(v.h)} hrs · ${fmtMoney(v.e)}` : undefined}
              onClick={() => onPick(k)}
              className={cn(
                'grid min-h-[48px] content-center gap-px rounded-md px-0.5 py-1 text-[13px] font-medium',
                v ? 'bg-[#1f3b63] text-white' : 'bg-slate-100 text-slate-400',
                sel && 'bg-[#f5a524]'
              )}
            >
              {i + 1}
              {v && <small className="truncate text-[10px] text-white/80">{fmtMoney0(v.e)}</small>}
            </button>
          );
        })}
      </div>
    </>
  );
}
