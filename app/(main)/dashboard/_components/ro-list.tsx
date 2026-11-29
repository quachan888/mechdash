'use client';

import { Fragment, useMemo, useState } from 'react';
import { fmtKey, periodLabel } from '@/lib/dates';
import { fmtHours, fmtMoney } from '@/lib/pay';
import { cn } from '@/lib/utils';
import type { DashRo, Filter } from './types';

type Sort = 'date' | 'earn' | 'zero';

export default function RoList({ ros, filter, onClear }: { ros: DashRo[]; filter: Filter; onClear: () => void }) {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('date');
  const [show, setShow] = useState(60);
  const [open, setOpen] = useState<string | null>(null);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    let L = s ? ros.filter((r) => `${r.ro} #${r.ro} ${r.customer} ${r.vehicle} ${r.jobs.map((j) => j.title).join(' ')}`.toLowerCase().includes(s)) : ros;
    if (sort === 'zero') L = L.filter((r) => r.hours === 0);
    return L.slice().sort(sort === 'earn' ? (a, b) => b.earned - a.earned : (a, b) => (a.date === b.date ? b.ro.localeCompare(a.ro) : a.date < b.date ? 1 : -1));
  }, [ros, q, sort]);
  const tH = list.reduce((s, r) => s + r.hours, 0);
  const tE = list.reduce((s, r) => s + r.earned, 0);

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-medium">Repair orders</h2>
          <p className="text-[13px] text-slate-500">
            {list.length.toLocaleString()} ROs · {fmtHours(tH)} hrs · <b>{fmtMoney(tE)}</b>
            {filter && (
              <>
                {' '}· {periodLabel(filter.k, filter.p)}
                <button onClick={onClear} className="ml-1.5 h-6 rounded-full bg-[#f5a524] px-2.5 text-xs font-semibold text-white">Clear ×</button>
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            type="search"
            value={q}
            onChange={(e) => { setQ(e.target.value); setShow(60); }}
            placeholder="Search RO #, customer, vehicle, job…"
            aria-label="Search repair orders"
            className="h-10 min-w-[240px] flex-1 rounded-full border bg-slate-50 px-4 text-sm"
          />
          <select value={sort} onChange={(e) => { setSort(e.target.value as Sort); setShow(60); }} aria-label="Sort" className="h-10 rounded-full border bg-slate-50 px-4 text-sm">
            <option value="date">Newest</option>
            <option value="earn">Highest earned</option>
            <option value="zero">Zero-hour ROs</option>
          </select>
        </div>
      </div>
      <div className="-mx-1.5 max-h-[640px] overflow-auto">
        <table className="w-full border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-white text-xs text-slate-500">
            <tr className="[&>th]:border-b [&>th]:px-2.5 [&>th]:py-2 [&>th]:text-left [&>th]:font-semibold">
              <th>Date</th><th>RO #</th><th>Vehicle</th><th className="!text-right">Hours</th><th className="!text-right">Earned</th><th>Customer</th>
            </tr>
          </thead>
          <tbody>
            {list.slice(0, show).map((r) => (
              <Fragment key={r.id}>
                <tr onClick={() => setOpen(open === r.id ? null : r.id)} className={cn('cursor-pointer hover:bg-slate-50 [&>td]:border-b [&>td]:px-2.5 [&>td]:py-2', open === r.id && 'bg-amber-50')}>
                  <td className="whitespace-nowrap">{fmtKey(r.date)}</td>
                  <td className="whitespace-nowrap font-semibold tabular-nums text-[#1f3b63]">{r.ro}</td>
                  <td>{r.vehicle}</td>
                  <td className="text-right tabular-nums">{r.hours.toFixed(1)}</td>
                  <td className="text-right font-semibold tabular-nums">{fmtMoney(r.earned)}</td>
                  <td>{r.customer}</td>
                </tr>
                {open === r.id && (
                  <tr>
                    <td colSpan={6} className="bg-slate-50 px-4 pb-3 pt-1">
                      {r.jobs.map((j, i) => (
                        <div key={i} className="flex justify-between gap-4 border-b py-2 text-[13px] last:border-b-0">
                          <span>
                            {j.title || 'Job'}
                            <span className="block text-xs text-slate-500">
                              {j.category}
                              {!j.labor && j.hours ? `${j.category ? ' · ' : ''}not charged to customer` : ''}
                            </span>
                          </span>
                          <span className="whitespace-nowrap tabular-nums">{fmtHours(j.hours)} h · <b>{fmtMoney(j.earned)}</b></span>
                        </div>
                      ))}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
            {!list.length && <tr><td colSpan={6} className="px-2.5 py-6 text-center text-slate-500">No ROs match.</td></tr>}
          </tbody>
        </table>
      </div>
      {list.length > show && (
        <button onClick={() => setShow(show + 60)} className="mt-3 h-10 rounded-full border px-5 text-[13px] font-semibold">Show more</button>
      )}
    </>
  );
}
