import { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, ArrowLeftRight, CheckCircle2, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Download, Hourglass, Landmark, Pencil, PiggyBank, Plus, ReceiptText, Trash2, XCircle, type LucideIcon } from 'lucide-react';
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
import { Avatar, Kpi, PageHeader, Panel, Segmented } from '@/components/ui/Layout';
import { Badge } from '@/components/ui/StatusBadge';
import { competence, financeSummary, iso, monthRange, monthSeries, nextMonth, periodTotals, PRO_LABORE, today, txState, type TxState } from '@/utils/domain';
import { cn, date, money } from '@/utils/format';
import { downloadCsv } from '@/utils/csv';
import { TX_STATE, TX_STATUS, TX_TONE, TX_TYPE, options } from '@/utils/labels';
import type { Transaction, TransactionType } from '@/types';
import { FinanceChart } from '@/features/finance/FinanceChart';
import { PartnersPanel } from '@/features/finance/PartnersPanel';
import { InvoiceDialog } from '@/features/finance/InvoiceDialog';

const CATEGORIES = ['Serviço recorrente', 'Projeto', 'Ferramentas', 'Fixo', 'Operacional', 'Tráfego Pago', 'Impostos', PRO_LABORE, 'Rendimento bancário', 'Outro'];
type Filter = 'todos' | 'receber' | 'pagar' | 'pagos' | 'vencidos';
const STATE_ICON: Record<TxState, LucideIcon> = { pending: Hourglass, overdue: CircleAlert, paid: CircleCheck, cancelled: XCircle };
const TYPE_ICON: Record<TransactionType, LucideIcon> = { income: ArrowUpRight, expense: ArrowDownRight, transfer_in: ArrowLeftRight, transfer_out: ArrowLeftRight };
const monthName = (month: string, withYear = false) => new Date(`${month}-15T12:00:00`).toLocaleDateString('pt-BR', withYear ? { month: 'long', year: 'numeric' } : { month: 'long' });
const isIn = (row: Transaction) => row.type === 'income' || row.type === 'transfer_in';

export default function FinancePage() {
  const { can } = useCurrentOrg();
  const notify = useToast();
  const confirm = useConfirm();
  const lookups = useLookups();
  const transactions = useRecords<Transaction>('transactions', { order: { column: 'due_date' }, limit: 5000 });
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [filter, setFilter] = useState<Filter>('todos');
  // Período da lista de lançamentos: null acompanha o mês da página; 'all' mostra todos os meses.
  const [listMonth, setListMonth] = useState<string | null>(null);
  const [clientFilter, setClientFilter] = useState('');
  const [editing, setEditing] = useState<Transaction | null | undefined>(undefined);
  const [paying, setPaying] = useState<Transaction | null>(null);
  const [paidOn, setPaidOn] = useState(today());
  const [invoice, setInvoice] = useState<{ transaction?: Transaction | null } | null>(null);
  const { from: start, to: end } = monthRange(month);
  const following = nextMonth(month);

  const cash = useMemo(() => financeSummary(transactions.rows, start, end), [transactions.rows, start, end]);
  const current = useMemo(() => periodTotals(transactions.rows, start, end), [transactions.rows, start, end]);
  const upcoming = useMemo(() => { const range = monthRange(nextMonth(month)); return periodTotals(transactions.rows, range.from, range.to); }, [transactions.rows, month]);
  const overall = useMemo(() => periodTotals(transactions.rows), [transactions.rows]);
  const series = useMemo(() => monthSeries(transactions.rows, month), [transactions.rows, month]);

  const period = listMonth || month;
  const periodMonths = useMemo(() => [...new Set([month, ...transactions.rows.map(row => competence(row).slice(0, 7)).filter(Boolean)])].sort().reverse(), [transactions.rows, month]);
  const rows = useMemo(() => { const range = period === 'all' ? null : monthRange(period); return transactions.rows.filter(row => {
    if (clientFilter && row.client_id !== clientFilter) return false;
    const inMonth = !range || (() => { const day = competence(row); return day >= range.from && day <= range.to; })();
    if (filter === 'vencidos') return txState(row) === 'overdue';
    if (!inMonth) return false;
    if (filter === 'receber') return row.status === 'pending' && row.type === 'income';
    if (filter === 'pagar') return row.status === 'pending' && row.type === 'expense';
    if (filter === 'pagos') return row.status === 'paid';
    return true;
  }).sort((a, b) => competence(a).localeCompare(competence(b))); }, [transactions.rows, filter, period, clientFilter]);
  // Clientes com lançamentos, para ver cliente por cliente quem já pagou e quem falta pagar.
  const financeClients = useMemo(() => { const ids = new Set(transactions.rows.map(row => row.client_id).filter(Boolean)); return lookups.clients.filter(client => ids.has(client.id)); }, [transactions.rows, lookups.clients]);
  const clientSummary = useMemo(() => {
    if (!clientFilter) return null;
    const range = period === 'all' ? null : monthRange(period);
    const mine = transactions.rows.filter(row => row.client_id === clientFilter && row.type === 'income' && row.status !== 'cancelled' && (!range || (competence(row) >= range.from && competence(row) <= range.to)));
    const sum = (list: Transaction[]) => list.reduce((total, row) => total + Number(row.amount), 0);
    return { paid: sum(mine.filter(row => row.status === 'paid')), open: sum(mine.filter(row => txState(row) === 'pending')), overdue: sum(mine.filter(row => txState(row) === 'overdue')) };
  }, [transactions.rows, clientFilter, period]);
  const overdueCount = useMemo(() => transactions.rows.filter(row => txState(row) === 'overdue').length, [transactions.rows]);
  const signed = (row: Transaction) => (isIn(row) ? 1 : -1) * Number(row.amount);
  const net = rows.filter(row => row.status !== 'cancelled').reduce((sum, row) => sum + signed(row), 0);

  const markPaid = async () => {
    if (!paying) return;
    const target = paying;
    const previous = { status: target.status, payment_date: target.payment_date };
    setPaying(null);
    try {
      await transactions.update(target.id, { status: 'paid', payment_date: paidOn });
      notify(`${target.description} confirmado em ${date(paidOn)}`, { undo: () => transactions.update(target.id, previous) });
    } catch (error) { notify((error as Error).message, { error: true }); }
  };

  const columns: Array<Column<Transaction>> = [
    { key: 'description', label: 'Descrição', render: row => {
      const client = lookups.client(row.client_id);
      const TypeIcon = TYPE_ICON[row.type];
      return (
        <span className="flex min-w-0 items-center gap-3 text-left">
          {client
            ? <Avatar square name={client.name} src={client.logo_url} size={38} />
            : <span aria-hidden className={`badge tone-${TX_TONE[row.type]} !grid size-[38px] shrink-0 place-items-center !rounded-[28%] !p-0`}><TypeIcon size={17} /></span>}
          <span className="min-w-0">
            <strong className="block">{row.description}</strong>
            <small className="flex flex-wrap items-center gap-x-1.5 text-[var(--muted)]">
              <span className="inline-flex items-center gap-0.5 font-bold" style={{ color: `var(--${TX_TONE[row.type]})` }}><TypeIcon size={12} aria-hidden />{TX_TYPE[row.type]}</span>
              {client && <span>· {client.name}</span>}{row.category && <span>· {row.category}</span>}{row.invoice_ref && <span>· Nota {row.invoice_ref}</span>}
            </small>
          </span>
        </span>
      );
    } },
    { key: 'due', label: 'Vencimento', render: row => <span className="whitespace-nowrap">{date(row.due_date)}{row.payment_date && row.status === 'paid' && <small className="block text-[var(--muted)]">pago {date(row.payment_date)}</small>}</span> },
    { key: 'status', label: 'Situação', render: row => { const state = txState(row); const Icon = STATE_ICON[state]; const label = state === 'paid' && isIn(row) ? 'Recebido' : TX_STATE[state].label; return <Badge tone={TX_STATE[state].tone}><Icon size={13} aria-hidden />{label}</Badge>; } },
    { key: 'amount', label: 'Valor', className: 'text-right', render: row => <strong className={cn('whitespace-nowrap tabular-nums', row.status === 'cancelled' ? 'text-[var(--muted)] line-through' : isIn(row) ? 'text-[var(--income)]' : 'text-[var(--expense)]')}>{isIn(row) ? '+ ' : '− '}{money(Number(row.amount))}</strong> },
    ...(can.finance ? [{ key: 'actions', label: 'Ações', className: 'w-px', render: (row: Transaction) => (
      <div className="flex justify-end gap-1">
        {row.type === 'income' && <Button variant="ghost" iconOnly label={`Gerar nota de cobrança de ${row.description}`} icon={<ReceiptText size={16} />} onClick={() => setInvoice({ transaction: row })} />}
        {can.editFinance && row.status === 'pending' && <Button variant="ghost" iconOnly label={`Marcar ${row.description} como ${row.type === 'income' ? 'recebido' : 'pago'}`} icon={<CheckCircle2 size={16} />} onClick={() => { setPaidOn(today()); setPaying(row); }} />}
        {can.editFinance && <Button variant="ghost" iconOnly label={`Editar ${row.description}`} icon={<Pencil size={16} />} onClick={() => setEditing(row)} />}
        {can.editFinance && <Button variant="ghost" iconOnly label={`Excluir ${row.description}`} icon={<Trash2 size={16} />} onClick={async () => { if (await confirm({ title: 'Excluir lançamento?', message: `“${row.description}” será excluído e os totais recalculados.` })) await transactions.remove(row.id).then(() => notify('Lançamento excluído'), error => notify(error.message, { error: true })); }} />}
      </div>
    ) }] : [])
  ];

  const exportCsv = () => downloadCsv(`financeiro-${period === 'all' ? 'todos' : period}.csv`, [['Descrição', 'Tipo', 'Categoria', 'Cliente', 'Vencimento', 'Pago em', 'Status', 'Valor'],
    ...rows.map(row => [row.description, TX_TYPE[row.type], row.category, lookups.clientName(row.client_id), row.due_date, row.payment_date, TX_STATUS[row.status].label, Number(row.amount)])]);
  const shift = (amount: number) => setMonth(nextMonth(month, amount));
  const isCurrentMonth = month === today().slice(0, 7);

  return (
    <>
      <PageHeader title="Financeiro" description="Fechamento do mês por vencimento: o que entra, o que sai e quanto sobra para o mês seguinte."
        actions={<>
          {can.editFinance && <Button icon={<ReceiptText size={16} />} onClick={() => setInvoice({})}>Nota de cobrança</Button>}
          {can.editFinance && <Button variant="primary" icon={<Plus size={17} />} onClick={() => setEditing(null)}>Novo lançamento</Button>}
        </>} />
      {transactions.error && <div className="mb-4"><ErrorBanner message={transactions.error} onRetry={transactions.reload} /></div>}

      <nav aria-label="Mês" className="mb-4 flex items-center gap-2">
        <Button iconOnly label="Mês anterior" icon={<ChevronLeft size={16} />} onClick={() => shift(-1)} />
        <label className="relative min-w-0 flex-1 sm:flex-none">
          <span className="sr-only">Escolher mês</span>
          <input type="month" className="control min-w-0 font-display !text-[17px] font-medium sm:!w-auto" value={month} onChange={event => event.target.value && setMonth(event.target.value)} />
        </label>
        <Button iconOnly label="Próximo mês" icon={<ChevronRight size={16} />} onClick={() => shift(1)} />
        {!isCurrentMonth && <Button variant="ghost" onClick={() => setMonth(today().slice(0, 7))}>Mês atual</Button>}
        <span className="ml-auto max-sm:hidden"><Button icon={<Download size={16} />} onClick={exportCsv} disabled={!rows.length}>CSV</Button></span>
      </nav>

      <h2 className="sr-only">Fechamento de {monthName(month, true)}</h2>
      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Faturamento do mês" icon={<ArrowUpRight size={18} />} tone="green" value={money(current.income)}
          detail={<>Recebido {money(current.incomeReceived)}{current.incomePending > 0 && <> · falta {money(current.incomePending)}</>}</>} />
        <Kpi label="Despesas do mês" icon={<ArrowDownRight size={18} />} tone="red" value={money(current.expense)}
          detail={<>Pago {money(current.expensePaid)}{current.expensePending > 0 && <> · falta {money(current.expensePending)}</>}</>} />
        <Kpi glow label={`Sobra para ${monthName(following)}`} icon={<PiggyBank size={18} />} tone={current.result >= 0 ? 'green' : 'red'} value={money(current.result)}
          detail="Faturamento − despesas do mês" />
        <Kpi label="Saldo em caixa" icon={<Landmark size={18} />} tone={cash.balance < 0 ? 'red' : undefined} value={money(cash.balance)} detail="Tudo o que já foi recebido menos o pago, até hoje" />
      </div>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="A receber no mês" icon={<Hourglass size={18} />} tone="amber" value={money(current.incomePending)}
          detail={current.lateIncomeCount ? <span className="font-bold text-[var(--red)]">+ {money(current.lateIncome)} vencido de meses anteriores</span> : 'Nada atrasado de meses anteriores'} />
        <Kpi label="A pagar no mês" icon={<Hourglass size={18} />} tone="amber" value={money(current.expensePending)}
          detail={current.lateExpenseCount ? <span className="font-bold text-[var(--red)]">+ {money(current.lateExpense)} vencido de meses anteriores</span> : `Pró-labore pago no mês: ${money(cash.proLabore)}`} />
        <section className="panel animate-rise col-span-2 grid content-start gap-3 !p-4 sm:!p-5" aria-labelledby="next-month-title">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id="next-month-title" className="font-display text-[15px] font-medium first-letter:uppercase sm:text-[17px]">Previsão de {monthName(following, true)}</h3>
            <Button variant="ghost" className="!min-h-8 !px-3 text-[13px]" onClick={() => setMonth(following)}>Ver mês <ChevronRight size={14} aria-hidden /></Button>
          </div>
          <dl className="grid grid-cols-3 gap-2">
            {[['Entra', upcoming.income, 'text-[var(--income)]'], ['Sai', upcoming.expense, 'text-[var(--expense)]'], ['Sobra', upcoming.result, upcoming.result >= 0 ? 'text-[var(--income)]' : 'text-[var(--expense)]']].map(([label, value, tone]) => (
              <div key={label as string} className="@container min-w-0 rounded-2xl bg-[var(--surface-2)] p-3">
                <dt className="text-[12px] font-bold text-[var(--muted)]">{label}</dt>
                <dd className={cn('m-0 font-display text-[clamp(14px,14cqi,22px)] font-semibold tabular-nums [overflow-wrap:anywhere]', tone as string)}>{money(value as number)}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <PartnersPanel rows={transactions.rows} team={lookups.team} from={start} to={end} monthLabel={monthName(month)} />
      <Panel title="Movimentação do mês" className="mb-4">
        <FinanceChart data={series} title={`Movimentação semanal de ${monthName(month, true)}`} />
      </Panel>
      <Panel title="Lançamentos">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <label className="sr-only" htmlFor="lancamentos-cliente">Cliente dos lançamentos</label>
          <select id="lancamentos-cliente" className="control !w-auto min-w-[min(100%,240px)]" value={clientFilter} onChange={event => setClientFilter(event.target.value)}>
            <option value="">Todos os clientes</option>
            {financeClients.map(client => <option key={client.id} value={client.id}>{client.name}</option>)}
          </select>
          {clientSummary && (
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] tabular-nums" aria-live="polite">
              <span className="flex items-center gap-1.5"><CircleCheck size={14} className="text-[var(--income)]" aria-hidden />Pagou <strong className="text-[var(--income)]">{money(clientSummary.paid)}</strong></span>
              <span className="flex items-center gap-1.5"><Hourglass size={14} className="text-[var(--warning)]" aria-hidden />Falta pagar <strong className="text-[var(--warning)]">{money(clientSummary.open)}</strong></span>
              {clientSummary.overdue > 0 && <span className="flex items-center gap-1.5"><CircleAlert size={14} className="text-[var(--expense)]" aria-hidden />Vencido <strong className="text-[var(--expense)]">{money(clientSummary.overdue)}</strong></span>}
            </p>
          )}
        </div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <Segmented label="Filtro" value={filter} onChange={setFilter} options={[
            { value: 'todos', label: 'Todos' }, { value: 'receber', label: 'A receber' }, { value: 'pagar', label: 'A pagar' }, { value: 'pagos', label: 'Pagos' },
            { value: 'vencidos', label: `Vencidos${overdueCount ? ` (${overdueCount})` : ''}` }]} />
          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="lancamentos-periodo">Período dos lançamentos</label>
            <select id="lancamentos-periodo" className="control !w-auto" value={period} onChange={event => setListMonth(event.target.value === month ? null : event.target.value)} disabled={filter === 'vencidos'}>
              {periodMonths.map(value => <option key={value} value={value}>{monthName(value, true).replace(/^./, letter => letter.toUpperCase())}</option>)}
              <option value="all">Todos os meses</option>
            </select>
            <span className="sm:hidden"><Button icon={<Download size={16} />} onClick={exportCsv} disabled={!rows.length}>CSV</Button></span>
          </div>
        </div>
        <DataTable rows={rows} columns={columns} loading={transactions.loading} caption="Lançamentos" pageSize={25}
          empty={emptyRows(filter === 'vencidos' ? 'Nenhuma conta vencida' : 'Nenhum lançamento neste filtro', filter === 'vencidos' ? 'Tudo em dia.' : 'Troque o mês ou crie um lançamento.')}
          footer={<tr><td colSpan={3} className="font-bold">Resultado ({rows.length})</td><td className={cn('text-right font-bold tabular-nums', net >= 0 ? 'text-[var(--income)]' : 'text-[var(--expense)]')}>{money(net)}</td>{can.finance && <td />}</tr>} />
      </Panel>

      <details className="panel group mt-4">
        <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-3 font-display text-[17px] font-medium">
          Totais de todos os meses
          <ChevronRight size={18} className="transition-transform group-open:rotate-90" aria-hidden />
        </summary>
        <p className="mt-1 mb-4 text-[13px] text-[var(--muted)]">Soma de todos os lançamentos cadastrados, por vencimento (cancelados fora).</p>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label="Faturamento total" icon={<ArrowUpRight size={18} />} tone="green" value={money(overall.income)} detail={`Recebido ${money(overall.incomeReceived)}`} />
          <Kpi label="Despesas totais" icon={<ArrowDownRight size={18} />} tone="red" value={money(overall.expense)} detail={`Pago ${money(overall.expensePaid)}`} />
          <Kpi label="Resultado total" icon={<PiggyBank size={18} />} tone={overall.result >= 0 ? 'green' : 'red'} value={money(overall.result)} detail="Faturamento − despesas" />
          <Kpi label="Lançamentos" value={String(overall.count)} detail="Receitas e despesas" />
        </div>
      </details>

      <Dialog open={Boolean(paying)} title={paying?.type === 'income' ? 'Confirmar recebimento' : 'Confirmar pagamento'} onClose={() => setPaying(null)}
        footer={<><Button onClick={() => setPaying(null)}>Cancelar</Button><Button variant="primary" onClick={markPaid}>Confirmar</Button></>}>
        <p className="mb-4">{paying?.description} · {money(paying?.amount)}</p>
        <TextField label="Data efetiva" type="date" value={paidOn} max={today()} onChange={event => setPaidOn(event.target.value)} />
      </Dialog>
      {invoice && <InvoiceDialog transaction={invoice.transaction} onClose={() => setInvoice(null)} />}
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
