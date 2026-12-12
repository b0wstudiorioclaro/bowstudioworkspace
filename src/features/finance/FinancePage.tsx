import { useMemo, useState } from 'react';
import { CheckCircle2, Download, Pencil, Plus, Trash2 } from 'lucide-react';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { useRecords } from '@/hooks/useRecords';
import { useLookups } from '@/hooks/useLookups';
import { useConfirm } from '@/components/ui/Confirm';
import { RecordForm } from '@/components/RecordForm';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextField } from '@/components/ui/Field';
import { DataTable, emptyRows, type Column } from '@/components/ui/DataTable';
import { ErrorBanner } from '@/components/ui/Feedback';
import { Kpi, PageHeader, Panel, Segmented } from '@/components/ui/Layout';
import { Badge } from '@/components/ui/StatusBadge';
import { financeSummary, iso, monthSeries, PRO_LABORE, today } from '@/utils/domain';
import { date, money } from '@/utils/format';
import { downloadCsv } from '@/utils/csv';
import { TX_STATUS, TX_TYPE, options } from '@/utils/labels';
import type { Transaction } from '@/types';
import { FinanceChart } from '@/features/finance/FinanceChart';
import { PartnersPanel } from '@/features/finance/PartnersPanel';

const CATEGORIES = ['Serviço recorrente', 'Projeto', 'Ferramentas', 'Fixo', 'Operacional', 'Tráfego Pago', 'Impostos', PRO_LABORE, 'Rendimento bancário', 'Outro'];
type Filter = 'todos' | 'receber' | 'pagar' | 'pagos';

export default function FinancePage() {
  const { can } = useCurrentOrg();
  const notify = useToast();
  const confirm = useConfirm();
  const lookups = useLookups();
  const transactions = useRecords<Transaction>('transactions', { order: { column: 'due_date' }, limit: 5000 });
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [filter, setFilter] = useState<Filter>('todos');
  const [editing, setEditing] = useState<Transaction | null | undefined>(undefined);
  const [paying, setPaying] = useState<Transaction | null>(null);
  const [paidOn, setPaidOn] = useState(today());
  const start = `${month}-01`;
  const end = iso(new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0));
  const summary = useMemo(() => financeSummary(transactions.rows, start, end), [transactions.rows, start, end]);
  const series = useMemo(() => monthSeries(transactions.rows, month), [transactions.rows, month]);

  const rows = useMemo(() => transactions.rows.filter(row => {
    const day = row.payment_date || row.due_date || '';
    if (filter === 'receber') return row.status === 'pending' && row.type === 'income';
    if (filter === 'pagar') return row.status === 'pending' && row.type === 'expense';
    if (filter === 'pagos') return row.status === 'paid' && day >= start && day <= end;
    return day >= start && day <= end;
  }), [transactions.rows, filter, start, end]);
  const signed = (row: Transaction) => (row.type === 'income' || row.type === 'transfer_in' ? 1 : -1) * Number(row.amount);
  const net = rows.filter(row => row.status !== 'cancelled').reduce((sum, row) => sum + signed(row), 0);

  const markPaid = async () => {
    if (!paying) return;
    const previous = { status: paying.status, payment_date: paying.payment_date };
    try {
      await transactions.update(paying.id, { status: 'paid', payment_date: paidOn });
      notify(`${paying.description} confirmado em ${date(paidOn)}`, { undo: () => transactions.update(paying.id, previous) });
      setPaying(null);
    } catch (error) { notify((error as Error).message, { error: true }); }
  };

  const columns: Array<Column<Transaction>> = [
    { key: 'description', label: 'Descrição', render: row => <span><strong>{row.description}</strong><small className="block text-[var(--muted)]">{TX_TYPE[row.type]} · {row.category || 'Sem categoria'} · {lookups.clientName(row.client_id)}</small></span> },
    { key: 'due', label: 'Vencimento', render: row => date(row.due_date) },
    { key: 'paid', label: 'Pago em', render: row => date(row.payment_date) },
    { key: 'status', label: 'Status', render: row => <Badge tone={TX_STATUS[row.status].tone}>{TX_STATUS[row.status].label}</Badge> },
    { key: 'amount', label: 'Valor', className: 'text-right', render: row => <strong className={signed(row) >= 0 ? 'text-[var(--green)]' : ''}>{money(signed(row))}</strong> },
    ...(can.editFinance ? [{ key: 'actions', label: 'Ações', className: 'w-px', render: (row: Transaction) => (
      <div className="flex gap-1">
        {row.status === 'pending' && <Button variant="ghost" iconOnly label={`Marcar ${row.description} como pago`} icon={<CheckCircle2 size={16} />} onClick={() => { setPaidOn(today()); setPaying(row); }} />}
        <Button variant="ghost" iconOnly label={`Editar ${row.description}`} icon={<Pencil size={16} />} onClick={() => setEditing(row)} />
        <Button variant="ghost" iconOnly label={`Excluir ${row.description}`} icon={<Trash2 size={16} />} onClick={async () => { if (await confirm({ title: 'Excluir lançamento?', message: `“${row.description}” será excluído e os totais recalculados.` })) await transactions.remove(row.id).then(() => notify('Lançamento excluído'), error => notify(error.message, { error: true })); }} />
      </div>
    ) }] : [])
  ];

  const exportCsv = () => downloadCsv(`financeiro-${month}.csv`, [['Descrição', 'Tipo', 'Categoria', 'Cliente', 'Vencimento', 'Pago em', 'Status', 'Valor'],
    ...rows.map(row => [row.description, TX_TYPE[row.type], row.category, lookups.clientName(row.client_id), row.due_date, row.payment_date, TX_STATUS[row.status].label, Number(row.amount)])]);

  return (
    <>
      <PageHeader title="Financeiro" description="Caixa real conta só o que foi pago; contas pendentes entram no projetado."
        actions={<>
          <label className="field !flex !items-center !gap-2"><span className="sr-only">Mês</span><input type="month" className="control !w-auto" value={month} onChange={event => event.target.value && setMonth(event.target.value)} /></label>
          <Button icon={<Download size={16} />} onClick={exportCsv} disabled={!rows.length}>CSV</Button>
          {can.editFinance && <Button variant="primary" icon={<Plus size={17} />} onClick={() => setEditing(null)}>Novo lançamento</Button>}
        </>} />
      {transactions.error && <div className="mb-4"><ErrorBanner message={transactions.error} onRetry={transactions.reload} /></div>}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Saldo em caixa" value={money(summary.balance)} detail="Recebido menos pago, até hoje" tone={summary.balance >= 0 ? undefined : 'red'} />
        <Kpi label="Saldo projetado" value={money(summary.projected)} detail="Inclui contas pendentes" />
        <Kpi label="A receber" value={money(summary.receivable)} detail={summary.overdueReceivables.length ? `${summary.overdueReceivables.length} vencidas` : 'Nenhuma vencida'} tone={summary.overdueReceivables.length ? 'red' : undefined} />
        <Kpi label="A pagar" value={money(summary.payable)} detail={`Pró-labore no mês: ${money(summary.proLabore)}`} />
      </div>
      <PartnersPanel rows={transactions.rows} team={lookups.team} from={start} to={end} monthLabel={new Date(`${start}T12:00:00`).toLocaleDateString('pt-BR', { month: 'long' })} />
      <Panel title="Desempenho do mês" className="mb-4">
        <FinanceChart data={series} title={`Movimentação semanal de ${month}`} />
      </Panel>
      <Panel>
        <div className="mb-4"><Segmented label="Filtro" value={filter} onChange={setFilter} options={[{ value: 'todos', label: 'Do mês' }, { value: 'receber', label: 'A receber' }, { value: 'pagar', label: 'A pagar' }, { value: 'pagos', label: 'Pagos no mês' }]} /></div>
        <DataTable rows={rows} columns={columns} loading={transactions.loading} caption="Lançamentos" pageSize={25}
          empty={emptyRows('Nenhum lançamento neste filtro', 'Troque o mês ou crie um lançamento.')}
          footer={<tr><td colSpan={4} className="font-bold">Total ({rows.length})</td><td className="text-right font-bold">{money(net)}</td><td /></tr>} />
      </Panel>
      <Dialog open={Boolean(paying)} title="Confirmar pagamento" onClose={() => setPaying(null)}
        footer={<><Button onClick={() => setPaying(null)}>Cancelar</Button><Button variant="primary" onClick={markPaid}>Confirmar</Button></>}>
        <p className="mb-4">{paying?.description} · {money(paying?.amount)}</p>
        <TextField label="Data efetiva" type="date" value={paidOn} max={today()} onChange={event => setPaidOn(event.target.value)} />
      </Dialog>
      {editing !== undefined && (
        <RecordForm key={editing?.id || 'new'} open title={editing ? 'Editar lançamento' : 'Novo lançamento'} onClose={() => setEditing(undefined)} initial={editing || { type: 'income', status: 'pending', due_date: today() }}
          fields={[
            { name: 'description', label: 'Descrição', required: true, full: true },
            { name: 'type', label: 'Tipo', type: 'select', required: true, options: options(TX_TYPE) },
            { name: 'amount', label: 'Valor (R$)', type: 'money', required: true },
            { name: 'category', label: 'Categoria', type: 'select', options: CATEGORIES.map(value => ({ value, label: value })) },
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
            if (editing) { await transactions.update(editing.id, row as Partial<Transaction>); notify('Lançamento atualizado'); return; }
            const count = Math.min(Math.max(Number(repeat) || 1, 1), 24);
            for (let index = 0; index < count; index++) {
              const due = row.due_date ? (() => { const base = new Date(`${row.due_date}T12:00:00`); base.setMonth(base.getMonth() + index); return iso(base); })() : null;
              await transactions.insert({ ...row, due_date: due, status: index ? 'pending' : row.status, payment_date: index ? null : row.payment_date, description: count > 1 ? `${row.description} (${index + 1}/${count})` : row.description } as Partial<Transaction>);
            }
            notify(count > 1 ? `${count} lançamentos criados` : 'Lançamento criado');
          }} />
      )}
    </>
  );
}
