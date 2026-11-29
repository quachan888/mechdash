'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { DollarSign, Plus, Trash2 } from 'lucide-react';
import { addDays, fmtKey, toKey, todayKey } from '@/lib/dates';
import { fmtMoney, rateEnds, rateSchedule } from '@/lib/pay';

type Rate = { id: string; rate: number; effectiveFrom: string; description: string | null };
type Row = { id?: string; rate: string; from: string; description: string };

/**
 * Labor rate history as a timeline: each rate applies from its start day until the next rate starts.
 * Edits are kept locally until Save, then written in one go.
 */
export default function RateTimeline() {
  const [saved, setSaved] = useState<Rate[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [usage, setUsage] = useState<Record<string, { hours: number; earned: number }>>({});
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch('/api/rates?usage=1');
    const data = await res.json().catch(() => ({}));
    const rates: Rate[] = data?.rates ?? [];
    setSaved(rates);
    setUsage(data?.usage ?? {});
    setRows(rates.map((r) => ({ id: r.id, rate: String(r.rate), from: toKey(r.effectiveFrom), description: r.description ?? '' })));
    setDirty(false);
  }, []);
  useEffect(() => { load().catch(() => toast.error('Failed to load rates')); }, [load]);

  const sorted = useMemo(() => rows.map((r, i) => ({ ...r, i })).sort((a, b) => (a.from < b.from ? -1 : 1)), [rows]);
  const ends = rateEnds(rateSchedule(sorted.filter((r) => r.from).map((r) => ({ rate: Number(r.rate) || 0, effectiveFrom: r.from }))));
  const current = rateSchedule(saved).filter((s) => s.from <= todayKey()).at(-1)?.rate;

  const set = (i: number, patch: Partial<Row>) => { setRows((R) => R.map((r, j) => (j === i ? { ...r, ...patch } : r))); setDirty(true); };

  function addRaise() {
    const last = sorted.at(-1);
    setRows((R) => [...R, { rate: last ? String(Number(last.rate) + 5) : '45', from: todayKey(), description: 'Raise' }]);
    setDirty(true);
  }

  async function saveAll() {
    const bad = rows.find((r) => !r.from || !(Number(r.rate) >= 0) || r.rate === '');
    if (bad) return toast.error('Every rate needs a start date and an amount');
    if (new Set(rows.map((r) => r.from)).size !== rows.length) return toast.error('Two rates start on the same day');
    if (!rows.length) return toast.error('Keep at least one rate');
    setBusy(true);
    try {
      await call('/api/rates', 'PUT', {
        rates: rows.map((r) => ({ id: r.id, rate: Number(r.rate), effectiveFrom: r.from, description: r.description || null })),
      });
      toast.success('Rates saved. Earnings now use the new rates everywhere.');
      await load();
    } catch (e: any) {
      toast.error(e.message || 'Saving rates failed');
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-md bg-white p-5 shadow-[0_6px_18px_rgba(31,59,99,0.08)]">
      <h2 className="flex items-center gap-2 font-medium"><DollarSign className="h-5 w-5 text-green-600" /> Labor rate history</h2>
      <p className="mb-3 text-[13px] text-slate-500">
        Each rate applies to ROs completed on or after its start day, until the next rate starts.{current != null && <> Current rate: <b>{fmtMoney(current)}/hr</b>.</>}
      </p>
      <div className="-mx-1.5 overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead className="text-xs text-slate-500">
            <tr className="[&>th]:border-b [&>th]:px-2 [&>th]:py-2 [&>th]:text-left [&>th]:font-semibold">
              <th>Starts</th><th>Ends</th><th>Rate ($/hr)</th><th>Note</th><th className="!text-right">Billed hrs</th><th className="!text-right">Earned</th><th></th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r, k) => {
              const u = r.id ? usage[r.id] : undefined;
              return (
                <tr key={r.id ?? `new${r.i}`} className="[&>td]:border-b [&>td]:px-2 [&>td]:py-2">
                  <td><input type="date" value={r.from} onChange={(e) => set(r.i, { from: e.target.value })} aria-label="Starts" className="h-9 rounded-md border px-2" /></td>
                  <td className="whitespace-nowrap text-slate-500">{ends[k] ? fmtKey(ends[k]) : 'Current'}</td>
                  <td><input type="number" min="0" step="0.25" value={r.rate} onChange={(e) => set(r.i, { rate: e.target.value })} aria-label="Rate" className="h-9 w-24 rounded-md border px-2" /></td>
                  <td><input value={r.description} onChange={(e) => set(r.i, { description: e.target.value })} aria-label="Note" className="h-9 w-full min-w-[120px] rounded-md border px-2" /></td>
                  <td className="text-right tabular-nums">{u && !dirty ? u.hours.toFixed(2) : '—'}</td>
                  <td className="text-right tabular-nums">{u && !dirty ? fmtMoney(u.earned) : '—'}</td>
                  <td>
                    {rows.length > 1 && (
                      <button type="button" aria-label="Remove rate" onClick={() => { setRows((R) => R.filter((_, j) => j !== r.i)); setDirty(true); }} className="p-1 text-slate-500 hover:text-red-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={addRaise} className="inline-flex h-10 items-center gap-1 rounded-full border px-4 text-sm font-semibold"><Plus className="h-4 w-4" /> Add a raise</button>
        <button type="button" disabled={!dirty || busy} onClick={saveAll} className="h-10 rounded-full bg-[#f5a524] px-5 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Saving…' : 'Save rates'}</button>
        {dirty && <><button type="button" onClick={load} className="h-10 rounded-full border px-4 text-sm font-semibold">Undo changes</button><span className="text-xs text-slate-500">Unsaved changes</span></>}
      </div>
      <p className="mt-2 text-xs text-slate-500">ROs completed before the first rate use the first rate. A rate that starts {fmtKey(addDays(todayKey(), 1))} or later only affects future ROs.</p>
    </section>
  );
}

async function call(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    throw new Error(d?.error || 'Saving rates failed');
  }
}
