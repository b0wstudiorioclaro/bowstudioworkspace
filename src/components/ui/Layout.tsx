import type { ReactNode } from 'react';
import { cn, initials } from '@/utils/format';

/** Cabeçalho da página. `highlight` aparece depois do título na cor de destaque (ex.: o nome da pessoa). */
export function PageHeader({ title, highlight, description, actions }: { title: string; highlight?: string; description?: string; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 tabIndex={-1} id="page-title" className="font-medium">{title}{highlight && <>{', '}<span className="text-[var(--accent)]">{highlight}</span></>}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-[14px] text-[var(--muted)]">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Panel({ title, actions, children, className, glow = false }: { title?: string; actions?: ReactNode; children: ReactNode; className?: string; glow?: boolean }) {
  return (
    <section className={cn('panel animate-rise', glow && 'panel-glow', className)}>
      {(title || actions) && <div className="mb-4 flex flex-wrap items-center justify-between gap-3">{title && <h2 className="font-medium">{title}</h2>}{actions}</div>}
      {children}
    </section>
  );
}

export function Kpi({ label, value, detail, tone, glow = false }: { label: string; value: string; detail?: string; tone?: 'green' | 'red'; glow?: boolean }) {
  return (
    <div className={cn('panel animate-rise grid content-start gap-4 !p-5', glow && 'panel-glow')}>
      <span className="font-display text-[17px] font-medium">{label}</span>
      <div className="grid gap-1.5">
        <strong className={cn('font-display text-[clamp(26px,2.6vw,36px)] leading-tight font-semibold tracking-[-.01em] tabular-nums', tone === 'green' && 'text-[var(--green)]', tone === 'red' && 'text-[var(--red)]')}>{value}</strong>
        {detail && <small className="text-[12px] text-[var(--muted)]">{detail}</small>}
      </div>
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

/** Grupo de pills: a opção escolhida ganha o preenchimento em gradiente. */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: Array<{ value: T; label: string }>; onChange: (value: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap gap-1.5">
      {options.map(option => (
        <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)} className="pill">
          {option.label}
        </button>
      ))}
    </div>
  );
}
