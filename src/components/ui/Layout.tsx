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

export type KpiTone = 'green' | 'red' | 'amber' | 'blue';
const KPI_TONE: Record<KpiTone, string> = { green: 'text-[var(--green)]', red: 'text-[var(--red)]', amber: 'text-[var(--amber)]', blue: 'text-[var(--blue)]' };

/**
 * Indicador. O valor escala com a largura do próprio cartão (container query), então
 * valores grandes como R$ 125.430,00 cabem no celular sem vazar da caixa.
 */
export function Kpi({ label, value, detail, tone, glow = false, icon, className }: { label: string; value: string; detail?: ReactNode; tone?: KpiTone; glow?: boolean; icon?: ReactNode; className?: string }) {
  return (
    <div className={cn('panel animate-rise @container grid min-w-0 content-start gap-3 !p-4 sm:!p-5', glow && 'panel-glow', className)}>
      <span className="flex min-w-0 items-center gap-2 font-display text-[15px] font-medium sm:text-[17px]">
        {icon && <span className={cn('shrink-0', tone ? KPI_TONE[tone] : 'text-[var(--muted)]')} aria-hidden>{icon}</span>}
        <span className="min-w-0">{label}</span>
      </span>
      <div className="grid min-w-0 gap-1.5">
        <strong className={cn('font-display text-[clamp(18px,13cqi,34px)] leading-tight font-semibold tracking-[-.01em] tabular-nums [overflow-wrap:anywhere]', tone && KPI_TONE[tone])}>{value}</strong>
        {detail && <small className="text-[12px] text-[var(--muted)]">{detail}</small>}
      </div>
    </div>
  );
}

/** Foto ou iniciais. `square` para logos de clientes (cantos arredondados, imagem inteira sem corte). */
export function Avatar({ name, src, size = 32, square = false }: { name: string; src?: string | null; size?: number; square?: boolean }) {
  return (
    <span aria-hidden className={cn('inline-grid shrink-0 place-items-center overflow-hidden border font-bold',
      square ? 'rounded-[28%] border-[var(--outline)] bg-[var(--surface-2)] text-[var(--ink)]' : 'rounded-full border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]',
      )} style={{ width: square ? `clamp(${size * 0.8}px, 14vw, ${size}px)` : size, aspectRatio: '1 / 1', height: 'auto', position: 'relative', fontSize: size * 0.36 }}>
      {src ? <img src={src} alt="" loading="lazy" className="absolute inset-0 size-full object-cover object-center" /> : initials(name)}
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
