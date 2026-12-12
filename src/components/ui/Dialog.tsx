import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/format';

interface Props { open: boolean; title: string; description?: string; onClose: () => void; children: ReactNode; footer?: ReactNode; drawer?: boolean; wide?: boolean }

/** Diálogo nativo (foco preso, Esc fecha). drawer=true abre pela lateral. */
export function Dialog({ open, title, description, onClose, children, footer, drawer = false, wide = false }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="dialog-title"
      className={cn('animate-pop m-auto max-h-[90dvh] overflow-hidden border border-[var(--outline)] bg-[var(--surface-3)] p-0 text-[var(--ink)] shadow-[var(--shadow-3)] backdrop:bg-[var(--scrim)]',
        drawer ? 'mr-0 h-dvh max-h-dvh w-full max-w-xl rounded-none sm:rounded-l-3xl' : cn('w-[calc(100%-2rem)] rounded-[28px]', wide ? 'max-w-4xl' : 'max-w-xl'))}>
      {open && (
        <div className="flex max-h-[inherit] flex-col">
          <header className="flex items-start justify-between gap-3 border-b border-[var(--line)] px-5 py-4">
            <div><h2 id="dialog-title">{title}</h2>{description && <p className="mt-1 text-[13px] text-[var(--muted)]">{description}</p>}</div>
            <Button variant="ghost" iconOnly label="Fechar" icon={<X size={18} />} onClick={onClose} />
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
          {footer && <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--line)] px-5 py-3">{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}
