import { useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { useLookups } from '@/hooks/useLookups';
import { RecordForm } from '@/components/RecordForm';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextField } from '@/components/ui/Field';
import { iso, PRO_LABORE, today } from '@/utils/domain';
import { date, money, parseMoney } from '@/utils/format';
import { TX_STATUS, TX_TYPE, options } from '@/utils/labels';
import type { Transaction } from '@/types';

const TX_CATEGORIES = ['Serviço recorrente', 'Projeto', 'Ferramentas', 'Fixo', 'Operacional', 'Tráfego Pago', 'Impostos', PRO_LABORE, 'Rendimento bancário', 'Outro'];

/** Gravação usada pelos diálogos: as funções do useRecords('transactions') da tela que abriu. */
export interface TxApi {
  insert: (row: Partial<Transaction>) => Promise<unknown>;
  update: (id: string, patch: Partial<Transaction>) => Promise<unknown>;
}

/** Criar ou editar um lançamento (valor, vencimento, status, cliente…). Mesmo formulário no Financeiro e no cliente. */
export function TransactionForm({ editing, preset, api, onClose }: { editing: Transaction | null; preset?: Partial<Transaction>; api: TxApi; onClose: () => void }) {
  const lookups = useLookups();
  const notify = useToast();
  return (
    <RecordForm key={editing?.id || 'new'} open title={editing ? 'Editar lançamento' : 'Novo lançamento'} onClose={onClose}
      initial={(editing || { type: 'income', status: 'pending', due_date: today(), ...preset }) as Record<string, unknown>}
      fields={[
        { name: 'description', label: 'Descrição', required: true, full: true },
        { name: 'type', label: 'Tipo', type: 'select', required: true, options: options(TX_TYPE) },
        { name: 'amount', label: 'Valor (R$)', type: 'money', required: true },
        { name: 'category', label: 'Categoria', type: 'select', options: TX_CATEGORIES.map(value => ({ value, label: value })) },
        { name: 'status', label: 'Status', type: 'select', required: true, options: options(TX_STATUS) },
        { name: 'due_date', label: 'Vencimento', type: 'date' }, { name: 'payment_date', label: 'Pago em', type: 'date' },
        { name: 'client_id', label: 'Cliente', type: 'select', options: lookups.clientOptions },
        { name: 'project_id', label: 'Projeto', type: 'select', options: lookups.projectOptions },
        { name: 'partner_id', label: 'Sócio (pró-labore)', type: 'select', options: lookups.teamOptions },
        { name: 'method', label: 'Meio de pagamento', type: 'select', options: ['Pix', 'Transferência bancária', 'Boleto', 'Cartão de crédito', 'Outro'].map(value => ({ value, label: value })) },
        ...(editing ? [] : [{ name: 'repeat', label: 'Repetir por meses', type: 'number' as const, hint: 'Lançamentos recorrentes: 1 cria só este.' }])
      ]}
      onSubmit={async values => {
        const { repeat, ...row } = values;
        if (Number(row.amount) < 0) throw new Error('Informe um valor positivo; o tipo define se entra ou sai.');
        if (row.status === 'paid' && !row.payment_date) row.payment_date = row.due_date || today();
        if (row.status !== 'paid') row.payment_date = null;
        if (editing) { await api.update(editing.id, row as Partial<Transaction>); notify('Lançamento atualizado'); return; }
        const count = Math.min(Math.max(Number(repeat) || 1, 1), 24);
        for (let index = 0; index < count; index++) {
          const due = row.due_date ? (() => { const base = new Date(`${row.due_date}T12:00:00`); base.setMonth(base.getMonth() + index); return iso(base); })() : null;
          await api.insert({ ...row, due_date: due, status: index ? 'pending' : row.status, payment_date: index ? null : row.payment_date, description: count > 1 ? `${row.description} (${index + 1}/${count})` : row.description } as Partial<Transaction>);
        }
        notify(count > 1 ? `${count} lançamentos criados` : 'Lançamento criado');
      }} />
  );
}

const toInput = (value: number) => value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Confirmar recebimento ou pagamento: data efetiva e o valor que entrou de fato
 * (se a conta foi lançada com valor errado, corrige aqui mesmo). Dá para desfazer.
 */
export function ReceiveDialog({ transaction, api, onClose }: { transaction: Transaction; api: TxApi; onClose: () => void }) {
  const notify = useToast();
  const [paidOn, setPaidOn] = useState(today());
  const [amount, setAmount] = useState(toInput(Number(transaction.amount)));
  const [error, setError] = useState('');
  const incoming = transaction.type === 'income' || transaction.type === 'transfer_in';

  const confirm = async () => {
    const value = parseMoney(amount);
    if (!Number.isFinite(value) || value <= 0) { setError('Informe um valor maior que zero.'); return; }
    if (!paidOn) { setError('Informe a data efetiva.'); return; }
    const previous = { status: transaction.status, payment_date: transaction.payment_date, amount: transaction.amount };
    const changed = Math.abs(value - Number(transaction.amount)) >= 0.005;
    onClose();
    try {
      await api.update(transaction.id, { status: 'paid', payment_date: paidOn, ...(changed ? { amount: value } : {}) });
      notify(`${transaction.description}: ${money(value)} ${incoming ? 'recebido' : 'pago'} em ${date(paidOn)}`, { undo: async () => { await api.update(transaction.id, previous); } });
    } catch (failure) { notify((failure as Error).message, { error: true }); }
  };

  return (
    <Dialog open title={incoming ? 'Confirmar recebimento' : 'Confirmar pagamento'} onClose={onClose} description={transaction.description}
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" onClick={() => void confirm()}>Confirmar</Button></>}>
      <div className="grid gap-4">
        <TextField label={incoming ? 'Valor recebido (R$)' : 'Valor pago (R$)'} inputMode="decimal" value={amount} onChange={event => setAmount(event.target.value)}
          hint={`Lançado como ${money(Number(transaction.amount))}. Se entrou outro valor, corrija aqui.`} />
        <TextField label="Data efetiva" type="date" value={paidOn} max={today()} onChange={event => setPaidOn(event.target.value)} />
        {error && <p role="alert" className="text-[var(--red)]">{error}</p>}
      </div>
    </Dialog>
  );
}
