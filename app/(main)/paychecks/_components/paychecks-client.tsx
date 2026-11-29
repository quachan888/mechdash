'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Bar, BarChart, CartesianGrid, Cell, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Plus, Upload, Copy, Trash2, Pencil, FileText } from 'lucide-react';
import { Kpi, KpiGrid, Segmented } from '@/components/kpi';
import { auditTotals, type AuditRow, type AuditStatus } from '@/lib/paycheck-audit';
import { addDays, fmtKey, fmtShort } from '@/lib/dates';
import { fmtHours, fmtMoney, fmtMoney0 } from '@/lib/pay';
import { cn } from '@/lib/utils';

type Filter = 'all' | 'under' | 'over' | 'off';
const STATUS_LABEL: Record<AuditStatus, string> = { under: 'Underpaid', over: 'Overpaid', ok: 'Match', na: 'No Tekmetric data' };
const STATUS_CLASS: Record<AuditStatus, string> = {
  under: 'bg-red-50 text-red-700',
  over: 'bg-green-50 text-green-700',
  ok: 'bg-slate-100 text-slate-500',
  na: 'bg-slate-100 text-slate-500',
};
const signed = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '') + fmtMoney(Math.abs(v));
const signed0 = (v: number) => (v >= 0 ? '+' : '−') + fmtMoney0(Math.abs(v));

const EMPTY_FORM = { id: '', paycheckDate: '', checkNumber: '', periodStart: '', periodEnd: '', hoursReceived: '', grossPay: '', deductions: '', withholdings: '', netPay: '', notes: '' };

export default function PaychecksClient({ rows }: { rows: AuditRow[] }) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>('all');
  const [view, setView] = useState<'diff' | 'both'>('diff');
  const [form, setForm] = useState<typeof EMPTY_FORM | null>(null);
  const [saving, setSaving] = useState(false);
  const [noteEdit, setNoteEdit] = useState<{ id: string; value: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const pdfRef = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [stub, setStub] = useState<{ name: string; warnings: string[]; updating: boolean } | null>(null);

  const t = useMemo(() => auditTotals(rows), [rows]);
  const shown = rows.filter((r) => filter === 'all' || (filter === 'off' ? r.status === 'under' || r.status === 'over' : r.status === filter));
  const chartData = rows
    .filter((r) => r.covered)
    .slice()
    .reverse()
    .map((r) => ({ label: fmtShort(r.checkDay), diff: r.diff, paid: r.hoursReceived, tek: r.tekHours, status: r.status, row: r }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const res = await fetch('/api/paychecks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, id: form.id || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? 'Save failed');
      toast.success('Paycheck saved');
      setForm(null);
      setStub(null);
      router.refresh();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function saveNote(id: string, notes: string) {
    setNoteEdit(null);
    const res = await fetch('/api/paychecks', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, notes }) });
    if (!res.ok) toast.error('Could not save the note');
    router.refresh();
  }

  async function remove(r: AuditRow) {
    if (!confirm(`Delete check ${r.checkNumber ?? fmtKey(r.checkDay)}?`)) return;
    const res = await fetch(`/api/paychecks?id=${r.id}`, { method: 'DELETE' });
    if (!res.ok) toast.error('Delete failed');
    router.refresh();
  }

  async function importCsv(file: File | undefined) {
    if (!file) return;
    const res = await fetch('/api/paychecks/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ csvText: await file.text() }) });
    const data = await res.json();
    if (!res.ok) toast.error(data?.error ?? 'Import failed');
    else toast.success(`Imported ${data.created} new, updated ${data.updated}${data.skipped ? `, skipped ${data.skipped}` : ''}`);
    if (fileRef.current) fileRef.current.value = '';
    router.refresh();
  }

  /** Read a pay stub PDF on the server and fill the form with what it found. Nothing is saved until Save. */
  async function readStub(file: File | undefined) {
    if (pdfRef.current) pdfRef.current.value = '';
    if (!file) return;
    setReading(true);
    try {
      const body = new FormData();
      body.append('file', file);
      const res = await fetch('/api/paychecks/parse-pdf', { method: 'POST', body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error ?? 'Could not read that PDF');
      const f = data.fields ?? {};
      const str = (v: unknown) => (v == null ? '' : String(v));
      const money = (v: unknown) => (typeof v === 'number' ? v.toFixed(2) : '');
      setForm({
        ...EMPTY_FORM,
        id: data.existing?.id ?? '',
        paycheckDate: str(f.paycheckDate),
        checkNumber: str(f.checkNumber),
        periodStart: str(f.periodStart),
        periodEnd: str(f.periodEnd),
        hoursReceived: str(f.hoursReceived),
        grossPay: money(f.grossPay),
        deductions: money(f.deductions),
        withholdings: money(f.withholdings),
        netPay: money(f.netPay),
        notes: data.existing?.notes ?? '',
      });
      setStub({ name: file.name, warnings: data.warnings ?? [], updating: Boolean(data.existing) });
      toast.success('Pay stub read. Check the numbers, then Save.');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setReading(false);
    }
  }

  async function copyCsv() {
    const h = 'check_date,check_no,period_start,period_end,hours_paid,tekmetric_hours,diff_hours,should_be,gross,diff,deductions,withholdings,net,status,notes';
    const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = rows.map((r) =>
      [r.checkDay, q(r.checkNumber), r.start, r.end, r.hoursReceived, r.covered ? r.tekHours : '', r.covered ? r.diffHours : '', r.covered ? r.expected : '', r.grossPay, r.covered ? r.diff : '', r.deductions, r.withholdings, r.netPay, STATUS_LABEL[r.status], q(r.notes)].join(',')
    );
    try {
      await navigator.clipboard.writeText([h, ...lines].join('\n'));
      toast.success('Copied as CSV');
    } catch {
      toast.error('Copy was blocked by the browser');
    }
  }

  const edit = (r: AuditRow) => {
    setStub(null);
    setForm({
      id: r.id,
      paycheckDate: r.checkDay,
      checkNumber: r.checkNumber ?? '',
      periodStart: r.start,
      periodEnd: r.end,
      hoursReceived: String(r.hoursReceived),
      grossPay: String(r.grossPay),
      deductions: String(r.deductions),
      withholdings: String(r.withholdings),
      netPay: String(r.netPay),
      notes: r.notes ?? '',
    });
  };

  return (
    <div className="space-y-5 p-3 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#1b2433] sm:text-2xl">Paychecks vs Tekmetric</h1>
          <p className="text-sm text-slate-500">Tekmetric hours = billed hours on ROs completed inside each pay period (Sun–Sat)</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => { setStub(null); setForm({ ...EMPTY_FORM }); }} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#f5a524] px-4 text-sm font-semibold text-white shadow-[0_4px_10px_rgba(245,165,36,0.35)]">
            <Plus className="h-4 w-4" /> Log paycheck
          </button>
          <button onClick={() => pdfRef.current?.click()} disabled={reading} className="inline-flex h-10 items-center gap-1.5 rounded-full border bg-white px-4 text-sm font-semibold disabled:opacity-60">
            <FileText className="h-4 w-4" /> {reading ? 'Reading…' : 'Upload pay stub (PDF)'}
          </button>
          <input ref={pdfRef} type="file" accept=".pdf,application/pdf" className="hidden" onChange={(e) => readStub(e.target.files?.[0])} />
          <button onClick={() => fileRef.current?.click()} className="inline-flex h-10 items-center gap-1.5 rounded-full border bg-white px-4 text-sm font-semibold">
            <Upload className="h-4 w-4" /> Import CSV
          </button>
          <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => importCsv(e.target.files?.[0])} />
          <button onClick={copyCsv} className="inline-flex h-10 items-center gap-1.5 rounded-full border bg-white px-4 text-sm font-semibold">
            <Copy className="h-4 w-4" /> Copy CSV
          </button>
        </div>
      </div>

      <KpiGrid>
        <Kpi big label="Gross pay" value={fmtMoney0(t.gross)} sub={`${t.checks} paychecks`} />
        <Kpi label="Net pay" value={fmtMoney0(t.net)} sub="after deductions & taxes" />
        <Kpi label="Tekmetric says you earned" value={fmtMoney0(t.expected)} sub={`${fmtHours(t.tekHours)} billed hrs × your rate`} />
        <Kpi label="Paid less than Tekmetric" value={`${t.underCount} checks`} sub={`${fmtMoney0(t.underTotal)} total`} />
        <Kpi label="Paid more than Tekmetric" value={`${t.overCount} checks`} sub={`${signed0(t.overTotal)} total`} />
        <Kpi label="Running balance" value={signed0(t.balance)} sub={t.balance >= 0 ? 'paid more than Tekmetric overall' : 'shop owes you overall'} tone={t.balance < -1 ? 'neg' : undefined} />
      </KpiGrid>

      {form && (
        <form onSubmit={save} className="rounded-md bg-white p-5 shadow-[0_6px_18px_rgba(31,59,99,0.08)]">
          <h2 className="mb-3 font-medium">{stub ? 'Check the pay stub' : form.id ? 'Edit paycheck' : 'Log a paycheck'}</h2>
          {stub && (
            <div className="mb-3 rounded-md bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
              Filled from <b>{stub.name}</b>. Nothing is saved yet: check each field, then Save.
              {stub.updating && <> Check #{form.checkNumber} is already logged, so saving will <b>update</b> it.</>}
              {stub.warnings.map((w, i) => <div key={i} className="mt-1">⚠ {w}</div>)}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {(
              [
                ['paycheckDate', 'Check date', 'date', true],
                ['checkNumber', 'Check #', 'text', false],
                ['periodStart', 'Pay period start (Sun)', 'date', false],
                ['periodEnd', 'Pay period end (Sat)', 'date', false],
                ['hoursReceived', 'Hours paid', 'text', true],
                ['grossPay', 'Gross $', 'text', true],
                ['deductions', 'Deductions $', 'text', false],
                ['withholdings', 'Withholdings $', 'text', false],
                ['netPay', 'Net pay $', 'text', false],
                ['notes', 'Note', 'text', false],
              ] as const
            ).map(([k, label, type, req]) => (
              <label key={k} className="grid gap-1 text-[13px]">
                {label}
                <input
                  type={type}
                  required={req}
                  inputMode={type === 'text' && k !== 'notes' && k !== 'checkNumber' ? 'decimal' : undefined}
                  value={form[k]}
                  onChange={(e) => {
                    const v = e.target.value;
                    setForm((f) => {
                      if (!f) return f;
                      const n = { ...f, [k]: v };
                      if (k === 'periodStart' && v && !f.periodEnd) n.periodEnd = addDays(v, 6);
                      return n;
                    });
                  }}
                  className="h-10 w-full min-w-0 rounded-md border bg-white px-2.5"
                />
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-500">Leave the pay period empty to use the Sun–Sat week before the check date.</p>
          <div className="mt-3 flex gap-2">
            <button disabled={saving} className="h-10 rounded-full bg-[#f5a524] px-5 text-sm font-semibold text-white">{saving ? 'Saving…' : 'Save paycheck'}</button>
            <button type="button" onClick={() => { setForm(null); setStub(null); }} className="h-10 rounded-full border px-5 text-sm font-semibold">Cancel</button>
          </div>
        </form>
      )}

      <section className="rounded-md bg-white p-5 shadow-[0_6px_18px_rgba(31,59,99,0.08)]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-medium">Paid vs Tekmetric</h2>
            <p className="text-[13px] text-slate-500">
              {view === 'diff' ? 'Each bar is one check: gross pay minus what Tekmetric hours × your rate say it should be' : 'Hours on the check vs billed hours in Tekmetric for that pay period'}
            </p>
          </div>
          <Segmented label="Chart" value={view} onChange={setView} options={[{ value: 'diff', label: '$ difference' }, { value: 'both', label: 'Both hours' }]} />
        </div>
        <div className="h-[300px]">
          {chartData.length ? (
            <ResponsiveContainer width="100%" height="100%">
              {view === 'diff' ? (
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#e8ebf0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#7a8496' }} tickLine={false} axisLine={false} minTickGap={16} />
                  <YAxis tick={{ fontSize: 11, fill: '#7a8496' }} tickLine={false} axisLine={false} tickFormatter={(v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}$${Math.abs(v)}`} width={56} />
                  <ReferenceLine y={0} stroke="#97a3b6" strokeWidth={1.5} />
                  <Tooltip content={<DiffTip />} cursor={{ fill: 'rgba(31,59,99,0.06)' }} />
                  <Bar dataKey="diff" radius={[2, 2, 2, 2]}>
                    {chartData.map((d, i) => (
                      <Cell key={i} fill={d.status === 'under' ? '#e5484d' : d.status === 'over' ? '#30a46c' : '#97a3b6'} />
                    ))}
                  </Bar>
                </BarChart>
              ) : (
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#e8ebf0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#7a8496' }} tickLine={false} axisLine={false} minTickGap={16} />
                  <YAxis tick={{ fontSize: 11, fill: '#7a8496' }} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}h`} width={44} />
                  <Tooltip formatter={(v: number) => `${fmtHours(v)} hrs`} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="paid" name="Paid" fill="#1f3b63" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="tek" name="Tekmetric" fill="#f5a524" radius={[2, 2, 0, 0]} />
                </BarChart>
              )}
            </ResponsiveContainer>
          ) : (
            <Empty />
          )}
        </div>
      </section>

      <section className="rounded-md bg-white p-5 shadow-[0_6px_18px_rgba(31,59,99,0.08)]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-medium">Paychecks</h2>
          <select value={filter} onChange={(e) => setFilter(e.target.value as Filter)} aria-label="Show" className="h-10 rounded-full border bg-slate-50 px-4 text-sm">
            <option value="all">All checks</option>
            <option value="under">Underpaid only</option>
            <option value="over">Overpaid only</option>
            <option value="off">Any mismatch</option>
          </select>
        </div>
        <div className="-mx-2 max-h-[640px] overflow-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-10 bg-white text-xs text-slate-500">
              <tr className="[&>th]:border-b [&>th]:px-2.5 [&>th]:py-2.5 [&>th]:text-left [&>th]:font-semibold">
                <th>Check date</th><th>Check #</th><th>Pay period</th>
                <th className="!text-right">Paid hrs</th><th className="!text-right">Tekmetric hrs</th><th className="!text-right">Diff hrs</th>
                <th className="!text-right">Should be</th><th className="!text-right">Gross paid</th><th className="!text-right">Diff $</th><th className="!text-right">Net</th>
                <th>Status / note</th><th></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className="align-top [&>td]:border-b [&>td]:px-2.5 [&>td]:py-2.5">
                  <td className="whitespace-nowrap">{fmtKey(r.checkDay)}</td>
                  <td className="whitespace-nowrap font-semibold tabular-nums text-[#1f3b63]">{r.checkNumber}</td>
                  <td className="whitespace-nowrap">{fmtShort(r.start)} – {fmtShort(r.end)}</td>
                  <td className="text-right tabular-nums">{fmtHours(r.hoursReceived)}</td>
                  <td className="text-right tabular-nums">{r.covered ? fmtHours(r.tekHours) : '—'}</td>
                  <td className="text-right tabular-nums">{r.covered ? `${r.diffHours > 0 ? '+' : ''}${fmtHours(r.diffHours)}` : '—'}</td>
                  <td className="whitespace-nowrap text-right tabular-nums">{r.covered ? fmtMoney(r.expected) : '—'}</td>
                  <td className="whitespace-nowrap text-right tabular-nums">
                    {fmtMoney(r.grossPay)}
                    <span className="block text-xs text-slate-500">{fmtMoney(r.avgRate)}/hr avg</span>
                  </td>
                  <td className={cn('whitespace-nowrap text-right font-semibold tabular-nums', r.status === 'under' && 'text-red-700', r.status === 'over' && 'text-green-700')}>
                    {r.covered ? signed(r.diff) : '—'}
                  </td>
                  <td className="whitespace-nowrap text-right tabular-nums">{fmtMoney(r.netPay)}</td>
                  <td className="min-w-[200px]">
                    <span className={cn('inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', STATUS_CLASS[r.status])}>{STATUS_LABEL[r.status]}</span>
                    {noteEdit?.id === r.id ? (
                      <input
                        autoFocus
                        value={noteEdit.value}
                        placeholder="e.g. Back pay, holiday, bonus"
                        onChange={(e) => setNoteEdit({ id: r.id, value: e.target.value })}
                        onBlur={() => saveNote(r.id, noteEdit.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') saveNote(r.id, noteEdit.value);
                          if (e.key === 'Escape') setNoteEdit(null);
                        }}
                        className="mt-1 h-8 w-full rounded-md border px-2 text-sm"
                      />
                    ) : (
                      <span className="block text-xs text-slate-500">
                        {r.notes ? `${r.notes} · ` : ''}
                        <button type="button" onClick={() => setNoteEdit({ id: r.id, value: r.notes ?? '' })} className="underline">
                          {r.notes ? 'edit note' : '+ note'}
                        </button>
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap">
                    <button onClick={() => edit(r)} aria-label="Edit" className="p-1 text-slate-500 hover:text-slate-900"><Pencil className="h-4 w-4" /></button>
                    <button onClick={() => remove(r)} aria-label="Delete" className="p-1 text-slate-500 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                  </td>
                </tr>
              ))}
              {!shown.length && (
                <tr><td colSpan={12} className="px-2.5 py-6 text-center text-slate-500">{rows.length ? 'No paychecks match.' : 'No paychecks yet. Log one, or import a CSV of your pay history.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Should be = Tekmetric billed hours in that pay period × the labor rate in effect on each RO&apos;s day (Settings). Diff $ = gross − should be; within $1 counts as a match.
          Back pay, bonuses or holiday pay show up as Overpaid on the check that pays them, so add a note. Small differences can also come from ROs completed late Saturday or re-opened after payroll.
          Upload pay stub (PDF) reads a Paychex stub on this server and fills the form for you to check. Import CSV columns: check_date, check_no, period_start, period_end, hours, gross, deductions, withholdings, net.
        </p>
      </section>
    </div>
  );
}

function DiffTip({ active, payload }: any) {
  const d = payload?.[0]?.payload;
  if (!active || !d) return null;
  const r: AuditRow = d.row;
  return (
    <div className="rounded bg-[#1f3b63] px-2.5 py-1.5 text-xs text-white">
      Check {fmtKey(r.checkDay)} · paid {fmtMoney(r.grossPay)} · should be {fmtMoney(r.expected)} · {signed(r.diff)}
      {r.notes ? ` · ${r.notes}` : ''}
    </div>
  );
}

function Empty() {
  return <div className="grid h-full place-items-center text-sm text-slate-500">No paychecks inside your Tekmetric data yet.</div>;
}
