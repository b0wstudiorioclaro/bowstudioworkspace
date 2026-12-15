import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Printer } from 'lucide-react';
import logo from '@/assets/logos/logotipo-bow.svg';
import { friendlyError, supabase } from '@/lib/supabase';
import { emitChange } from '@/hooks/useRecords';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { useLookups } from '@/hooks/useLookups';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Checkbox, SelectField, TextArea, TextField } from '@/components/ui/Field';
import { today } from '@/utils/domain';
import { date, money, parseMoney } from '@/utils/format';
import type { Client, ClientContract, FinanceSettings, Transaction } from '@/types';

const METHODS = ['Pix', 'Transferência bancária', 'Boleto', 'Cartão de crédito', 'Outro'];
const DEFAULT_NOTES = 'Agradecemos a parceria e a confiança! Após o pagamento, envie o comprovante pelo WhatsApp.';

interface Draft {
  number: string; clientId: string; contact: string; category: string; scope: string; amount: string; due: string;
  method: string; pixKey: string; receiver: string; notes: string; register: boolean;
}

const invoiceNumber = () => `B0W-${today().slice(0, 7).replace('-', '')}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;

/**
 * Nota de cobrança em A4 para um cliente: pré-visualização ao vivo e impressão (ou "Salvar como PDF" do navegador).
 * Aberta de uma conta a receber, grava o número da nota no lançamento; aberta do cliente, pode lançar a conta a receber.
 */
export function InvoiceDialog({ transaction, clientId, onClose }: { transaction?: Transaction | null; clientId?: string | null; onClose: () => void }) {
  const { orgId, can } = useCurrentOrg();
  const notify = useToast();
  const lookups = useLookups();
  const startClient = transaction?.client_id || clientId || '';
  const [draft, setDraft] = useState<Draft>(() => ({
    number: transaction?.invoice_ref || invoiceNumber(), clientId: startClient, contact: '', category: '', scope: transaction?.description || '',
    amount: transaction ? String(transaction.amount) : '', due: transaction?.due_date || today(), method: transaction?.method || 'Pix',
    pixKey: '', receiver: '', notes: DEFAULT_NOTES, register: !transaction
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft(current => ({ ...current, [key]: value }));
  const client = lookups.client(draft.clientId) as Client | null;

  // Dados de cobrança da organização (Configurações > Financeiro) e do contrato do cliente.
  useEffect(() => {
    void supabase.from('finance_settings').select('pix_key, receiver_name, invoice_notes').eq('organization_id', orgId).maybeSingle().then(({ data }) => {
      const settings = data as FinanceSettings | null;
      if (settings) setDraft(current => ({ ...current, pixKey: current.pixKey || settings.pix_key || '', receiver: current.receiver || settings.receiver_name || 'BØW Studio', notes: settings.invoice_notes || current.notes }));
      else setDraft(current => ({ ...current, receiver: current.receiver || 'BØW Studio' }));
    });
  }, [orgId]);
  useEffect(() => {
    if (!draft.clientId) return;
    void supabase.from('client_contracts').select('*').eq('client_id', draft.clientId).maybeSingle().then(({ data }) => {
      const contract = data as ClientContract | null;
      const known = lookups.client(draft.clientId) as Client | null;
      setDraft(current => ({
        ...current,
        contact: contract?.contact_name || current.contact,
        category: current.category || (known?.category === 'projeto' ? 'Projeto pontual' : 'Serviço recorrente mensal'),
        amount: current.amount || (contract?.contract_value != null ? String(contract.contract_value) : ''),
        method: transaction?.method || contract?.payment_method || current.method,
        scope: current.scope || 'Prestação de serviços criativos e digitais'
      }));
    });
    // Só quando o cliente muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.clientId]);

  const amount = parseMoney(draft.amount);
  const clientName = client?.name || 'Cliente';

  const print = async () => {
    setError('');
    if (!draft.clientId) { setError('Escolha o cliente.'); return; }
    if (!draft.number.trim() || !draft.due || !Number.isFinite(amount) || amount <= 0) { setError('Preencha número, vencimento e um valor maior que zero.'); return; }
    setSaving(true);
    try {
      if (can.editFinance) {
        await supabase.from('finance_settings').upsert({ organization_id: orgId, pix_key: draft.pixKey.trim() || null, receiver_name: draft.receiver.trim() || null });
        if (transaction && transaction.invoice_ref !== draft.number.trim()) {
          const { error: failure } = await supabase.from('transactions').update({ invoice_ref: draft.number.trim() }).eq('id', transaction.id);
          if (failure) throw new Error(friendlyError(failure));
          emitChange('transactions');
        }
        if (!transaction && draft.register) {
          const { error: failure } = await supabase.from('transactions').insert({
            organization_id: orgId, client_id: draft.clientId, type: 'income', status: 'pending', amount, due_date: draft.due, method: draft.method,
            category: draft.category.toLowerCase().includes('projeto') ? 'Projeto' : 'Serviço recorrente', invoice_ref: draft.number.trim(),
            description: [draft.category, draft.scope].filter(Boolean).join(' · ').slice(0, 140) || `Cobrança ${clientName}`
          });
          if (failure) throw new Error(friendlyError(failure));
          emitChange('transactions');
          set('register', false);
          notify('Conta a receber lançada');
        }
      }
      // O título vira o nome sugerido do PDF.
      const title = document.title;
      document.title = `Nota de cobrança ${clientName} ${draft.due}`;
      window.print();
      document.title = title;
    } catch (failure) { setError((failure as Error).message); }
    finally { setSaving(false); }
  };

  const sheet = useMemo(() => <InvoiceSheet draft={draft} clientName={clientName} clientLogo={client?.logo_url || null} amount={Number.isFinite(amount) ? amount : 0} />, [draft, clientName, client?.logo_url, amount]);

  return (
    <>
      <Dialog open wide title="Nota de cobrança" description="Confira a prévia e use Imprimir para salvar em PDF." onClose={onClose}
        footer={<>{error && <p role="alert" className="mr-auto text-[var(--red)]">{error}</p>}<Button onClick={onClose}>Fechar</Button><Button variant="primary" icon={<Printer size={16} />} loading={saving} onClick={print}>Imprimir / salvar PDF</Button></>}>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <form className="grid content-start gap-3 sm:grid-cols-2" onSubmit={event => { event.preventDefault(); void print(); }}>
            <TextField label="Número da nota" value={draft.number} onChange={event => set('number', event.target.value)} />
            <SelectField label="Cliente" value={draft.clientId} options={lookups.clientOptions} placeholder="Escolha" disabled={Boolean(transaction?.client_id)} onChange={event => setDraft(current => ({ ...current, clientId: event.target.value, contact: '', category: '', amount: transaction ? current.amount : '' }))} />
            <TextField label="Contato do cliente" value={draft.contact} onChange={event => set('contact', event.target.value)} />
            <TextField label="Tipo de serviço" value={draft.category} onChange={event => set('category', event.target.value)} />
            <TextArea className="sm:col-span-2" label="Descrição dos serviços" value={draft.scope} onChange={event => set('scope', event.target.value)} />
            <TextField label="Valor (R$)" inputMode="decimal" value={draft.amount} onChange={event => set('amount', event.target.value)} />
            <TextField label="Vencimento" type="date" value={draft.due} onChange={event => set('due', event.target.value)} />
            <SelectField label="Forma de pagamento" value={draft.method} options={METHODS.map(value => ({ value, label: value }))} onChange={event => set('method', event.target.value)} />
            <TextField label="Chave Pix ou dados bancários" value={draft.pixKey} onChange={event => set('pixKey', event.target.value)} />
            <TextField className="sm:col-span-2" label="Favorecido (nome e CNPJ)" value={draft.receiver} onChange={event => set('receiver', event.target.value)} />
            <TextArea className="sm:col-span-2" label="Observações" value={draft.notes} onChange={event => set('notes', event.target.value)} />
            {!transaction && can.editFinance && <div className="sm:col-span-2"><Checkbox label="Lançar como conta a receber ao imprimir" hint="Cria o lançamento pendente com este valor e vencimento." checked={draft.register} onChange={event => set('register', event.target.checked)} /></div>}
          </form>
          <div className="min-w-0">
            <span className="mb-2 block text-[13px] font-bold text-[var(--muted)]">Prévia</span>
            <div className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
              <FitWidth>{sheet}</FitWidth>
            </div>
          </div>
        </div>
      </Dialog>
      {createPortal(<div className="print-root">{sheet}</div>, document.body)}
    </>
  );
}

/** Folha A4 da nota. Cores fixas de papel (não seguem o tema) para imprimir igual em qualquer tela. */
function InvoiceSheet({ draft, clientName, clientLogo, amount }: { draft: Draft; clientName: string; clientLogo: string | null; amount: number }) {
  return (
    <article className="invoice-sheet" aria-label="Nota de cobrança">
      <header className="invoice-head">
        <div className="invoice-logos">
          <img src={logo} alt="BØW Studio" className="invoice-bow" />
          {clientLogo && <><span className="invoice-x" aria-hidden>×</span><img src={clientLogo} alt={clientName} className="invoice-client-logo" /></>}
        </div>
        <div className="invoice-meta">
          <h2>Nota de cobrança</h2>
          <p>Nº <strong>{draft.number || '—'}</strong></p>
          <p>Emitida em {new Date().toLocaleDateString('pt-BR')}</p>
        </div>
      </header>
      <section className="invoice-parties">
        <div><small>De</small><strong>{draft.receiver || 'BØW Studio'}</strong></div>
        <div><small>Para</small><strong>{clientName}</strong>{draft.contact && <span>{draft.contact}</span>}</div>
      </section>
      <table className="invoice-table">
        <thead><tr><th>Serviço</th><th>Vencimento</th><th className="invoice-right">Valor</th></tr></thead>
        <tbody><tr>
          <td><strong>{draft.category || 'Serviço'}</strong><span>{draft.scope || 'Descrição dos serviços prestados'}</span></td>
          <td>{date(draft.due)}</td>
          <td className="invoice-right">{money(amount)}</td>
        </tr></tbody>
      </table>
      <div className="invoice-total"><span>Total a pagar</span><strong>{money(amount)}</strong></div>
      <section className="invoice-payment">
        <div><small>Forma de pagamento</small><strong>{draft.method}</strong></div>
        <div><small>Chave Pix / dados bancários</small><strong className="invoice-break">{draft.pixKey || '—'}</strong></div>
        <div><small>Favorecido</small><strong>{draft.receiver || '—'}</strong></div>
      </section>
      {draft.notes.trim() && <p className="invoice-notes">{draft.notes}</p>}
      <footer className="invoice-foot">BØW Studio · Gestão criativa</footer>
    </article>
  );
}

/** Reduz a folha A4 (794 px) para caber na largura da coluna da prévia. */
function FitWidth({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const observer = new ResizeObserver(([entry]) => setScale(Math.min(1, entry.contentRect.width / 794)));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  return <div ref={ref} className="w-full"><div style={{ zoom: scale }}>{children}</div></div>;
}
