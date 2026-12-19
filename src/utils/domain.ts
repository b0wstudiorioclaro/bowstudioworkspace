// Regras de negócio portadas de legacy/app/domain.js.
import type { ClientContract, Contract, DisplayStatus, Project, Task, Transaction, WorkStatus, Deliverable } from '@/types';

export const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export const today = () => iso(new Date());
export const shiftDay = (day: string, amount: number) => { const date = new Date(`${day}T12:00:00`); date.setDate(date.getDate() + amount); return iso(date); };
export const isOpenStatus = (status: WorkStatus) => status !== 'concluido' && status !== 'cancelado';

/** Atraso derivado de prazo, horário e status (a coluna status nunca grava "atrasado"). */
export function isOverdue(task: Pick<Task, 'deadline' | 'deadline_time' | 'status' | 'archived_at'>, now = new Date()): boolean {
  if (!task.deadline || task.archived_at || !isOpenStatus(task.status)) return false;
  const day = iso(now);
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return task.deadline < day || (task.deadline === day && !!task.deadline_time && task.deadline_time.slice(0, 5) < time);
}
export const displayStatus = (task: Pick<Task, 'deadline' | 'deadline_time' | 'status' | 'archived_at'>): DisplayStatus => isOverdue(task) ? 'atrasado' : task.status;

/**
 * Situação do contrato exibida na lista de clientes, derivada do registro de contrato.
 * Assinado com vigência vencida vira "vencido"; a 30 dias do fim, "vencendo".
 */
export type ContractState = 'sem_contrato' | 'pendente' | 'enviado' | 'assinado' | 'vencendo' | 'vencido' | 'encerrado';
export function contractState(contract: Pick<ClientContract, 'contract_status' | 'expires_at'> | null | undefined, day = today()): ContractState {
  if (!contract) return 'sem_contrato';
  const status = contract.contract_status || 'pendente';
  if (status !== 'assinado' || !contract.expires_at) return status;
  if (contract.expires_at < day) return 'vencido';
  return contract.expires_at <= shiftDay(day, 30) ? 'vencendo' : 'assinado';
}

/** O link vence no primeiro limite entre 14 dias e o fim da vigência em São Paulo. */
export function signatureDeadline(expires: string | null, now: Date) {
  const end = expires ? new Date(`${shiftDay(expires, 1)}T00:00:00-03:00`).getTime() : Infinity;
  return new Date(Math.min(now.getTime() + 14 * 86400000, end)).toISOString();
}

export function contractStage(contract: Pick<Contract, 'contract_status' | 'expires_at' | 'link_until'>, now = new Date()) {
  if (contract.contract_status === 'pendente') return 'rascunho';
  if (contract.contract_status === 'enviado' && contract.link_until && Date.parse(contract.link_until) <= now.getTime()) return 'expirado';
  return contractState(contract, iso(now));
}

export function validSigner(name: string, email: string, accepted: boolean) {
  return accepted && name.trim().length >= 3 && name.trim().length <= 160 && email.trim().length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/**
 * Progresso do projeto. Com etapas no escopo (entregáveis), conta as etapas concluídas;
 * sem etapas, conta as demandas concluídas do projeto.
 */
export function projectProgress(project: Pick<Project, 'id'>, tasks: Task[], deliverables: Deliverable[] = []) {
  const stages = deliverables.filter(item => item.project_id === project.id && item.status !== 'cancelado');
  const rows = stages.length ? stages : tasks.filter(item => item.project_id === project.id && !item.archived_at && item.status !== 'cancelado');
  const done = rows.filter(row => row.status === 'concluido').length;
  return { done, total: rows.length, percent: rows.length ? Math.round((done * 100) / rows.length) : 0 };
}

export type Health = 'no_prazo' | 'em_risco' | 'atrasado' | 'concluido';
export function projectHealth(project: Project, progress: number, now = new Date()): Health {
  if (project.status === 'concluido') return 'concluido';
  if (!project.deadline) return 'no_prazo';
  const day = iso(now);
  if (project.deadline < day) return 'atrasado';
  if (project.start_date && project.start_date < project.deadline) {
    const span = new Date(project.deadline).getTime() - new Date(project.start_date).getTime();
    const elapsed = (now.getTime() - new Date(project.start_date).getTime()) / span;
    if (elapsed - progress / 100 > 0.25) return 'em_risco';
  }
  return 'no_prazo';
}

const cents = (value: number | null | undefined) => Math.round((Number(value) || 0) * 100);
const total = (rows: Transaction[]) => rows.reduce((sum, row) => sum + cents(row.amount), 0) / 100;
export const PRO_LABORE = 'Pró-labore';
const confirmedDate = (row: Transaction) => row.payment_date || row.due_date || '';

/**
 * Caixa real: recebimentos confirmados e entradas manuais menos despesas pagas e saídas manuais.
 * Contas pendentes ficam fora do caixa real e entram só no projetado. Pró-labore pago conta uma vez.
 */
export function financeSummary(rows: Transaction[], from = '', to = '9999-12-31') {
  const active = rows.filter(row => row.status !== 'cancelled');
  const paid = active.filter(row => row.status === 'paid');
  const pending = active.filter(row => row.status === 'pending');
  const inflow = paid.filter(row => row.type === 'income' || row.type === 'transfer_in');
  const outflow = paid.filter(row => row.type === 'expense' || row.type === 'transfer_out');
  const inside = (row: Transaction) => { const day = confirmedDate(row); return day >= from && day <= to; };
  const balance = (cents(total(inflow)) - cents(total(outflow))) / 100;
  const receivable = total(pending.filter(row => row.type === 'income'));
  const payable = total(pending.filter(row => row.type === 'expense'));
  return {
    balance, receivable, payable,
    projected: (cents(balance) + cents(receivable) - cents(payable)) / 100,
    periodIncome: total(inflow.filter(inside)),
    periodExpense: total(outflow.filter(inside)),
    proLabore: total(outflow.filter(row => row.category === PRO_LABORE && inside(row))),
    overdueReceivables: pending.filter(row => row.type === 'income' && row.due_date && row.due_date < today())
  };
}

/** Mês (AAAA-MM) → primeiro e último dia, e o mês seguinte. */
export const monthRange = (month: string) => ({ from: `${month}-01`, to: iso(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)) });
export const nextMonth = (month: string, amount = 1) => iso(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + amount, 1)).slice(0, 7);

/** Data de competência de um lançamento: vencimento; sem vencimento, a data do pagamento ou do cadastro. */
export const competence = (row: Pick<Transaction, 'due_date' | 'payment_date' | 'created_at'>) => row.due_date || row.payment_date || (row.created_at || '').slice(0, 10);

/**
 * Fechamento por competência (receitas e despesas com vencimento no período, pagas ou não; canceladas fora).
 * `result` = faturamento − despesas: resultado do período, sem o saldo em caixa.
 * Entradas e saídas manuais (transferências) não são faturamento nem despesa e ficam só no caixa.
 */
export function periodTotals(rows: Transaction[], from = '', to = '9999-12-31', day = today()) {
  const active = rows.filter(row => row.status !== 'cancelled');
  const inside = active.filter(row => { const when = competence(row); return when >= from && when <= to; });
  const incomes = inside.filter(row => row.type === 'income');
  const expenses = inside.filter(row => row.type === 'expense');
  const income = total(incomes), expense = total(expenses);
  const late = (type: Transaction['type']) => active.filter(row => row.type === type && row.status === 'pending' && row.due_date && row.due_date < from && row.due_date < day);
  return {
    income, expense,
    incomeReceived: total(incomes.filter(row => row.status === 'paid')),
    incomePending: total(incomes.filter(row => row.status === 'pending')),
    expensePaid: total(expenses.filter(row => row.status === 'paid')),
    expensePending: total(expenses.filter(row => row.status === 'pending')),
    result: (cents(income) - cents(expense)) / 100,
    /** Pendentes de meses anteriores (ainda não pagos). */
    lateIncome: total(late('income')), lateIncomeCount: late('income').length,
    lateExpense: total(late('expense')), lateExpenseCount: late('expense').length,
    count: inside.length
  };
}

/** Sobra do mês seguinte: a receber no mês + saldo disponível em caixa − a pagar no mês. */
export function nextMonthSurplus(receivable: number, balance: number, payable: number) {
  return (cents(receivable) + cents(balance) - cents(payable)) / 100;
}

/** Situação exibida de um lançamento: pendente com vencimento passado vira "vencido". */
export type TxState = 'pending' | 'paid' | 'cancelled' | 'overdue';
export const txState = (row: Pick<Transaction, 'status' | 'due_date'>, day = today()): TxState =>
  row.status === 'pending' && row.due_date && row.due_date < day ? 'overdue' : row.status;

/** Série semanal do mês para o gráfico: entradas, saídas e saldo acumulado. */
/**
 * Pró-labore por sócio no período: pago (pela data efetiva) e a pagar (pendente com vencimento no período,
 * mais o que ficou em atraso de meses anteriores). Cada lançamento conta uma vez, pelo sócio do lançamento.
 * `partners` são os sócios a mostrar mesmo sem lançamento; quem recebeu pró-labore entra mesmo fora da lista.
 */
export interface PartnerDraw { id: string | null; paid: number; pending: number; overdue: number; yearPaid: number; lastPayment: string | null }
export function partnerDraws(rows: Transaction[], partners: string[], from: string, to: string, day = today()): PartnerDraw[] {
  const draws = rows.filter(row => row.type === 'expense' && row.status !== 'cancelled' && (row.category === PRO_LABORE || Boolean(row.partner_id)));
  const year = from.slice(0, 4);
  const ids = [...new Set([...partners, ...draws.map(row => row.partner_id || null)])];
  return ids.map(id => {
    const mine = draws.filter(row => (row.partner_id || null) === id);
    const paid = mine.filter(row => row.status === 'paid');
    const pending = mine.filter(row => row.status === 'pending');
    const inPeriod = paid.filter(row => { const date = confirmedDate(row); return date >= from && date <= to; });
    const due = pending.filter(row => row.due_date && row.due_date >= from && row.due_date <= to);
    const late = pending.filter(row => row.due_date && row.due_date < from && row.due_date < day);
    const last = paid.map(confirmedDate).filter(Boolean).sort().at(-1) || null;
    return { id, paid: total(inPeriod), pending: total(due), overdue: total(late), yearPaid: total(paid.filter(row => confirmedDate(row).startsWith(year))), lastPayment: last };
  }).filter(item => item.id !== null || item.paid || item.pending || item.overdue);
}

export function monthSeries(rows: Transaction[], month: string) {
  const start = `${month}-01`;
  const last = iso(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0));
  const paid = rows.filter(row => row.status === 'paid');
  const series = [];
  let running = 0;
  for (let cursor = start; cursor <= last; cursor = shiftDay(cursor, 7)) {
    const end = [last, shiftDay(cursor, 6)].sort()[0];
    const inWeek = paid.filter(row => confirmedDate(row) >= cursor && confirmedDate(row) <= end);
    const inflow = total(inWeek.filter(row => row.type === 'income' || row.type === 'transfer_in'));
    const outflow = total(inWeek.filter(row => row.type === 'expense' || row.type === 'transfer_out'));
    running += inflow - outflow;
    series.push({ label: `${Number(cursor.slice(-2))}–${Number(end.slice(-2))}`, entradas: inflow, saidas: outflow, saldo: Math.round(running * 100) / 100 });
  }
  return series;
}

/** Tráfego: CPL = investimento ÷ leads, CPC = investimento ÷ cliques, CTR = cliques ÷ impressões. */
export function trafficMetrics(values: { investment?: number | null; leads?: number | null; clicks?: number | null; impressions?: number | null }) {
  const ratio = (a?: number | null, b?: number | null) => a != null && b ? Number(a) / Number(b) : null;
  return { cpl: ratio(values.investment, values.leads), cpc: ratio(values.investment, values.clicks), ctr: ratio(values.clicks, values.impressions) };
}
