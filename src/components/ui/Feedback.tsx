import type { ReactNode } from 'react';
import { CircleAlert, Inbox, RefreshCw, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export function EmptyState({ title, text, icon: Icon = Inbox, action }: { title: string; text?: string; icon?: LucideIcon; action?: ReactNode }) {
  return (
    <div className="grid min-h-40 place-items-center content-center gap-2 px-4 py-8 text-center">
      <span className="grid size-12 place-items-center rounded-full border border-[var(--outline)] bg-[var(--surface-2)] text-[var(--accent)]"><Icon size={20} aria-hidden /></span>
      <strong>{title}</strong>
      {text && <p className="max-w-sm text-[var(--muted)]">{text}</p>}
      {action && <div className="mt-1 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Carregando" className="grid gap-3">
      {Array.from({ length: rows }, (_, index) => <div key={index} className="skeleton h-11" style={{ width: `${100 - (index % 3) * 12}%` }} />)}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="tone-red flex items-start gap-3 rounded-2xl border border-[var(--red)] bg-[var(--tone-red-bg)] px-4 py-3">
      <CircleAlert size={18} className="mt-0.5 shrink-0 text-[var(--red)]" aria-hidden />
      <p className="flex-1">{message}</p>
      {onRetry && <Button variant="ghost" icon={<RefreshCw size={15} />} onClick={onRetry}>Tentar de novo</Button>}
    </div>
  );
}
