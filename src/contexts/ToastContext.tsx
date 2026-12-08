import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, CircleAlert } from 'lucide-react';

interface Toast { id: number; message: string; error: boolean; undo?: () => void | Promise<void> }
interface ToastState { notify: (message: string, options?: { error?: boolean; undo?: () => void | Promise<void> }) => void }

const ToastContext = createContext<ToastState | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<number>(0);
  const notify = useCallback<ToastState['notify']>((message, options = {}) => {
    window.clearTimeout(timer.current);
    setToast({ id: Date.now(), message, error: Boolean(options.error), undo: options.undo });
    timer.current = window.setTimeout(() => setToast(null), options.undo ? 7000 : 4200);
  }, []);
  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
        {toast && (
          <div key={toast.id} className="animate-pop pointer-events-auto flex max-w-lg items-center gap-3 rounded-2xl border border-[var(--line-strong)] bg-[var(--surface-3)] py-2 pr-2 pl-4 shadow-[var(--shadow-2)]">
            {toast.error ? <CircleAlert size={18} className="text-[var(--red)]" aria-hidden /> : <CheckCircle2 size={18} className="text-[var(--green)]" aria-hidden />}
            <span className="py-1">{toast.message}</span>
            {toast.undo && <button type="button" className="btn btn-ghost" onClick={async () => { const undo = toast.undo; setToast(null); await undo?.(); }}>Desfazer</button>}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const value = useContext(ToastContext);
  if (!value) throw new Error('useToast precisa do ToastProvider.');
  return value.notify;
}
