import type { ReactNode } from 'react';
import { cn, initials } from '@/utils/format';

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0"><h1 tabIndex={-1} id="page-title">{title}</h1>{description && <p className="mt-2 max-w-2xl text-[var(--muted)]">{description}</p>}</div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Panel({ title, actions, children, className }: { title?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('panel animate-rise', className)}>
      {(title || actions) && <div className="mb-4 flex flex-wrap items-center justify-between gap-3">{title && <h2>{title}</h2>}{actions}</div>}
      {children}
    </section>
  );
}

export function Kpi({ label, value, detail, tone }: { label: string; value: string; detail?: string; tone?: 'green' | 'red' }) {
  return (
    <div className="panel animate-rise grid gap-1 !p-4">
      <span className="text-[13px] font-medium text-[var(--muted)]">{label}</span>
      <strong className={cn('font-display text-[clamp(24px,2.6vw,34px)] leading-tight font-semibold tracking-[-.01em] tabular-nums', tone === 'green' && 'text-[var(--green)]', tone === 'red' && 'text-[var(--red)]')}>{value}</strong>
      {detail && <small className="text-[12px] text-[var(--muted)]">{detail}</small>}
    </div>
  );
}

export function Avatar({ name, src, size = 32 }: { name: string; src?: string | null; size?: number }) {
  return (
    <span aria-hidden className="inline-grid shrink-0 place-items-center overflow-hidden rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] font-bold text-[var(--accent)]" style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {src ? <img src={src} alt="" className="size-full object-cover" /> : initials(name)}
    </span>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: Array<{ value: T; label: string }>; onChange: (value: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex gap-0.5 rounded-full border border-[var(--line)] bg-[var(--surface-2)] p-1">
      {options.map(option => (
        <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}
          className={cn('min-h-8 rounded-full px-3 text-[13px] font-bold transition-colors', option.value === value ? 'bg-[var(--surface-1)] text-[var(--ink)] shadow-[0_0_0_1px_var(--line)]' : 'text-[var(--muted)] hover:text-[var(--ink)]')}>
          {option.label}
        </button>
      ))}
    </div>
  );
}
