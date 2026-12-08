// Regras de negócio portadas de legacy/app/domain.js.
import type { DisplayStatus, Project, Task, Transaction, WorkStatus, Deliverable } from '@/types';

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

/** Progresso: demandas concluídas sobre as consideradas; canceladas ficam fora. */
export function projectProgress(project: Pick<Project, 'id'>, tasks: Task[], deliverables: Deliverable[] = []) {
  const rows = [
    ...deliverables.filter(item => item.project_id === project.id && item.status !== 'cancelado'),
    ...tasks.filter(item => item.project_id === project.id && !item.archived_at && item.status !== 'cancelado')
  ];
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

/** Série semanal do mês para o gráfico: entradas, saídas e saldo acumulado. */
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
