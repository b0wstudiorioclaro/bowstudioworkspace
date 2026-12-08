import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';

interface Request { title: string; message: string; confirm?: string; danger?: boolean; resolve: (value: boolean) => void }
const ConfirmContext = createContext<((options: Omit<Request, 'resolve'>) => Promise<boolean>) | null>(null);

/** Confirmação obrigatória antes de excluir ou de ações sem volta. */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<Request | null>(null);
  const ask = useCallback((options: Omit<Request, 'resolve'>) => new Promise<boolean>(resolve => setRequest({ ...options, resolve })), []);
  const finish = (value: boolean) => { request?.resolve(value); setRequest(null); };
  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      <Dialog open={Boolean(request)} title={request?.title || ''} onClose={() => finish(false)}
        footer={<><Button onClick={() => finish(false)} autoFocus>Cancelar</Button><Button variant={request?.danger === false ? 'primary' : 'danger'} onClick={() => finish(true)}>{request?.confirm || 'Excluir'}</Button></>}>
        <p>{request?.message}</p>
      </Dialog>
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const value = useContext(ConfirmContext);
  if (!value) throw new Error('useConfirm precisa do ConfirmProvider.');
  return value;
}
