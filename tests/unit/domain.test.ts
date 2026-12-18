import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Transaction } from '../../src/types/index.ts';
import { contractState, displayStatus, financeSummary, isOverdue, nextMonth, nextMonthSurplus, partnerDraws, periodTotals, projectProgress, txState } from '../../src/utils/domain.ts';

const now = new Date('2026-12-08T15:00:00');
const task = (extra: Record<string, unknown>) => ({ deadline: null, deadline_time: null, status: 'a_fazer', archived_at: null, ...extra }) as never;

test('atraso vem do prazo, do horário e do status', () => {
  assert.equal(isOverdue(task({ deadline: '2026-12-07' }), now), true);
  assert.equal(isOverdue(task({ deadline: '2026-12-08', deadline_time: '14:00' }), now), true);
  assert.equal(isOverdue(task({ deadline: '2026-12-08', deadline_time: '16:00' }), now), false);
  assert.equal(isOverdue(task({ deadline: '2026-12-08' }), now), false);
  assert.equal(isOverdue(task({ deadline: '2026-12-01', status: 'concluido' }), now), false);
  assert.equal(isOverdue(task({ deadline: '2026-12-01', archived_at: '2026-12-02' }), now), false);
  assert.equal(displayStatus(task({ deadline: '2000-01-01' })), 'atrasado');
});

test('progresso ignora demandas canceladas e arquivadas', () => {
  const rows = [
    { project_id: 'p', status: 'concluido', archived_at: null },
    { project_id: 'p', status: 'a_fazer', archived_at: null },
    { project_id: 'p', status: 'cancelado', archived_at: null },
    { project_id: 'p', status: 'concluido', archived_at: '2026-01-01' },
    { project_id: 'x', status: 'concluido', archived_at: null }
  ] as never[];
  assert.deepEqual(projectProgress({ id: 'p' }, rows), { done: 1, total: 2, percent: 50 });
});

test('conta pendente fica fora do caixa real e pró-labore conta uma vez', () => {
  const row = (extra: Record<string, unknown>) => ({ type: 'income', status: 'paid', amount: 0, category: null, due_date: '2026-12-01', payment_date: '2026-12-01', ...extra }) as never;
  const summary = financeSummary([
    row({ amount: 1000.1 }),
    row({ amount: 6500.5, status: 'pending' }),
    row({ type: 'expense', amount: 300, category: 'Pró-labore' }),
    row({ type: 'expense', amount: 200, status: 'pending' }),
    row({ amount: 999, status: 'cancelled' })
  ], '2026-12-01', '2026-12-31');
  assert.equal(summary.balance, 700.1);
  assert.equal(summary.receivable, 6500.5);
  assert.equal(summary.payable, 200);
  assert.equal(summary.projected, 7000.6);
  assert.equal(summary.proLabore, 300);
  assert.equal(summary.periodExpense, 300);
});

test('pró-labore por sócio separa pago, a pagar e atrasado', () => {
  const row = (extra: Record<string, unknown>) => ({ type: 'expense', status: 'paid', amount: 1000, category: 'Pró-labore', partner_id: 'a', due_date: '2026-12-05', payment_date: '2026-12-05', ...extra }) as never;
  const rows = [
    row({}), row({ amount: 500, status: 'pending', payment_date: null, due_date: '2026-12-20' }),
    row({ amount: 300, status: 'pending', payment_date: null, due_date: '2026-11-05' }),
    row({ partner_id: 'b', payment_date: '2026-11-30', due_date: '2026-11-30' }),
    row({ status: 'cancelled' }), row({ category: 'Ferramentas', partner_id: null })
  ];
  const [a, b, c] = partnerDraws(rows, ['a', 'b', 'c'], '2026-12-01', '2026-12-31', '2026-12-12');
  assert.deepEqual(a, { id: 'a', paid: 1000, pending: 500, overdue: 300, yearPaid: 1000, lastPayment: '2026-12-05' });
  assert.equal(b.paid, 0); assert.equal(b.yearPaid, 1000);
  assert.deepEqual(c, { id: 'c', paid: 0, pending: 0, overdue: 0, yearPaid: 0, lastPayment: null });
});

test('situação do contrato vem do status e da vigência', () => {
  assert.equal(contractState(null, '2026-12-12'), 'sem_contrato');
  assert.equal(contractState({ contract_status: null, expires_at: null }, '2026-12-12'), 'pendente');
  assert.equal(contractState({ contract_status: 'assinado', expires_at: '2026-12-01' }, '2026-12-12'), 'vencido');
  assert.equal(contractState({ contract_status: 'assinado', expires_at: '2027-01-05' }, '2026-12-12'), 'vencendo');
  assert.equal(contractState({ contract_status: 'assinado', expires_at: '2027-06-01' }, '2026-12-12'), 'assinado');
  assert.equal(contractState({ contract_status: 'enviado', expires_at: '2020-01-01' }, '2026-12-12'), 'enviado');
});

test('fechamento do mês: faturamento menos despesas, por competência', () => {
  const row = (extra: Record<string, unknown>) => ({ type: 'income', status: 'pending', amount: 0, due_date: null, payment_date: null, created_at: '2026-12-01T00:00:00Z', ...extra }) as Transaction;
  const rows = [
    row({ amount: 3000, status: 'paid', due_date: '2026-12-05', payment_date: '2026-12-06' }),
    row({ amount: 1500, due_date: '2026-12-20' }),
    row({ amount: 999, status: 'cancelled', due_date: '2026-12-20' }),
    row({ amount: 700, type: 'expense', status: 'paid', due_date: '2026-12-10', payment_date: '2026-12-10' }),
    row({ amount: 300.1, type: 'expense', due_date: '2026-12-28' }),
    row({ amount: 400, due_date: '2026-11-15' }),
    row({ amount: 50, type: 'transfer_in', status: 'paid', due_date: '2026-12-02' }),
    row({ amount: 2000, due_date: '2027-01-10' })
  ];
  const month = periodTotals(rows, '2026-12-01', '2026-12-31', '2026-12-14');
  assert.equal(month.income, 4500);
  assert.equal(month.incomeReceived, 3000);
  assert.equal(month.incomePending, 1500);
  assert.equal(month.expense, 1000.1);
  assert.equal(month.result, 3499.9);
  // O caixa já inclui os recebimentos e pagamentos confirmados. Só somamos os pendentes do período.
  const cash = financeSummary(rows);
  assert.equal(nextMonthSurplus(month.incomePending, cash.balance, month.expensePending), 3549.9);
  const settled = rows.map(row => row.status === 'pending' && row.due_date?.startsWith('2026-12') ? { ...row, status: 'paid' as const, payment_date: row.due_date } : row);
  const after = periodTotals(settled, '2026-12-01', '2026-12-31', '2026-12-31');
  assert.equal(nextMonthSurplus(after.incomePending, financeSummary(settled).balance, after.expensePending), 3549.9);
  assert.equal(month.lateIncome, 400);
  assert.equal(month.lateIncomeCount, 1);
  assert.equal(periodTotals(rows).income, 6900);
  assert.equal(nextMonth('2026-12'), '2027-01');
  assert.equal(txState({ status: 'pending', due_date: '2026-12-01' }, '2026-12-14'), 'overdue');
  assert.equal(txState({ status: 'paid', due_date: '2026-12-01' }, '2026-12-14'), 'paid');
});

test('sobra para o mês seguinte soma a receber e saldo disponível e desconta a pagar', () => {
  assert.equal(nextMonthSurplus(4500, 1900, 1500), 4900);
  assert.equal(nextMonthSurplus(1000.1, 200.2, 100.3), 1100);
  assert.equal(nextMonthSurplus(200, -500, 100), -400);
  assert.equal(nextMonthSurplus(0, 250, 0), 250);
});

test('com etapas no escopo, o progresso conta as etapas concluídas', () => {
  const stage = (status: string) => ({ project_id: 'p', status }) as never;
  const tasks = [task({ project_id: 'p', status: 'concluido' })];
  assert.deepEqual(projectProgress({ id: 'p' }, tasks, [stage('concluido'), stage('em_andamento'), stage('pendente'), stage('pendente')]), { done: 1, total: 4, percent: 25 });
  assert.deepEqual(projectProgress({ id: 'p' }, tasks, []), { done: 1, total: 1, percent: 100 });
});
