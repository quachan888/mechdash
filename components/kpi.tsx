import { cn } from '@/lib/utils';

/** KPI tile in the artifact style: white card, or navy when `big`. */
export function Kpi({ label, value, sub, big, tone }: { label: string; value: string; sub?: string; big?: boolean; tone?: 'neg' | 'pos' }) {
  return (
    <div
      className={cn(
        'relative rounded-md px-4 py-3.5 shadow-[0_6px_18px_rgba(31,59,99,0.08)]',
        big ? 'bg-[#1f3b63] text-white shadow-[0_10px_24px_rgba(31,59,99,0.35)]' : 'bg-white'
      )}
    >
      {big && <span className="absolute right-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-white text-xs font-bold text-[#1f3b63]">$</span>}
      <div className={cn('text-[13px] font-medium', big ? 'text-white/75' : 'text-slate-500')}>{label}</div>
      <div
        className={cn(
          'mt-1 whitespace-nowrap text-2xl font-semibold tabular-nums leading-tight',
          tone === 'neg' && 'text-red-700',
          tone === 'pos' && 'text-green-700'
        )}
      >
        {value}
      </div>
      {sub && <div className={cn('truncate text-xs', big ? 'text-white/75' : 'text-slate-500')}>{sub}</div>}
    </div>
  );
}

export function KpiGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-6">{children}</div>;
}

/** Pill segmented control. */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap gap-0.5 rounded-full bg-slate-100 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            'h-8 rounded-full px-3.5 text-[13px] font-semibold transition-colors',
            o.value === value ? 'bg-[#f5a524] text-white' : 'text-slate-500 hover:text-slate-800'
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** White card on the grey page. */
export function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <section className={cn('rounded-md bg-white p-4 shadow-[0_6px_18px_rgba(31,59,99,0.08)] sm:p-5', className)}>{children}</section>;
}
