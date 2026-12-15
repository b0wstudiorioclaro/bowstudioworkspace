import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowUpRight, CalendarCheck, CalendarDays, FileCheck2, Hourglass, Landmark } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useRecords } from '@/hooks/useRecords';
import { useLookups } from '@/hooks/useLookups';
import { EmptyState, Skeleton } from '@/components/ui/Feedback';
import { Kpi, PageHeader, Panel } from '@/components/ui/Layout';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { FinanceChart } from '@/features/finance/FinanceChart';
import { displayStatus, financeSummary, isOpenStatus, isOverdue, monthRange, monthSeries, periodTotals, projectProgress, shiftDay, today } from '@/utils/domain';
import { dateTime, money } from '@/utils/format';
import { STATUS } from '@/utils/labels';
import type { Approval, AuditLog, Deliverable, DisplayStatus, Task, Transaction } from '@/types';

const ORDER: DisplayStatus[] = ['atrasado', 'pendente', 'em_andamento', 'esperando_material', 'esperando_retorno', 'em_aprovacao', 'pausado', 'concluido'];
const TONE_VAR: Record<string, string> = { neutral: 'var(--tone-neutral-fg)', blue: 'var(--blue)', purple: 'var(--purple)', amber: 'var(--amber)', cyan: 'var(--cyan)', green: 'var(--green)', red: 'var(--red)', orange: 'var(--orange)' };

export default function DashboardPage() {
  const { profile, user } = useAuth();
  const { can, membership } = useCurrentOrg();
  const lookups = useLookups();
  const tasks = useRecords<Task>('tasks', { realtime: true });
  const stages = useRecords<Deliverable>('project_deliverables', { select: 'id, project_id, status, organization_id, created_at', limit: 5000 });
  const approvals = useRecords<Approval>('approvals', { match: { status: 'pending' } });
  const transactions = useRecords<Transaction>('transactions', { enabled: can.finance, limit: 5000 });
  const activity = useRecords<AuditLog & { id: string }>('audit_logs', { enabled: can.admin, limit: 8 });
  const month = today().slice(0, 7);

  const open = tasks.rows.filter(task => isOpenStatus(task.status));
  const overdue = open.filter(task => isOverdue(task));
  const dueToday = open.filter(task => task.deadline === today() && !isOverdue(task));
  const dueWeek = open.filter(task => task.deadline && task.deadline > today() && task.deadline <= shiftDay(today(), 7));
  const counts = useMemo(() => ORDER.map(status => ({ status, count: tasks.rows.filter(task => task.status !== 'cancelado' && displayStatus(task) === status).length })).filter(item => item.count), [tasks.rows]);
  const total = counts.reduce((sum, item) => sum + item.count, 0);
  const finance = useMemo(() => can.finance ? financeSummary(transactions.rows, `${month}-01`, today()) : null, [can.finance, transactions.rows, month]);
  const closing = useMemo(() => can.finance ? periodTotals(transactions.rows, monthRange(month).from, monthRange(month).to) : null, [can.finance, transactions.rows, month]);
  const activeProjects = lookups.projects.filter(project => isOpenStatus(project.status)).slice(0, 6);
  const first = (profile?.full_name || user?.email || '').split(' ')[0];
  const hour = new Date().getHours();

  const strip = [
    { label: 'Atrasadas', value: overdue.length, icon: AlertTriangle, to: '/demandas?filtro=atrasadas', tone: overdue.length ? 'text-[var(--red)]' : '' },
    { label: 'Entregas hoje', value: dueToday.length, icon: CalendarCheck, to: '/demandas?filtro=semana', tone: '' },
    { label: 'Nesta semana', value: dueWeek.length, icon: CalendarDays, to: '/demandas?filtro=semana', tone: '' },
    { label: 'Aprovações pendentes', value: approvals.rows.length, icon: FileCheck2, to: '/aprovacoes', tone: approvals.rows.length ? 'text-[var(--amber)]' : '' }
  ];

  return (
    <>
      <PageHeader title={hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'} highlight={first || undefined}
        description={new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })} />
      <section aria-label="Hoje" className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {strip.map(item => (
          <Link key={item.label} to={item.to} className="panel animate-rise flex items-center gap-4 !p-5 text-[var(--ink)] no-underline transition-colors hover:border-[var(--line-strong)]">
            <span className="grid size-11 shrink-0 place-items-center rounded-full border border-[var(--outline)] bg-[var(--surface-2)]"><item.icon size={19} strokeWidth={1.75} className={item.tone || 'text-[var(--muted)]'} aria-hidden /></span>
            <span className="grid"><strong className={`font-display text-[30px] leading-none font-semibold tabular-nums ${item.tone}`}>{tasks.loading ? '–' : item.value}</strong><small className="text-[var(--muted)]">{item.label}</small></span>
          </Link>
        ))}
      </section>
      {finance && (
        <section aria-label="Financeiro" className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
          <Kpi label="Faturamento do mês" icon={<ArrowUpRight size={18} />} tone="green" value={money(closing!.income)} detail={`Recebido ${money(closing!.incomeReceived)}`} />
          <Kpi label="A receber no mês" icon={<Hourglass size={18} />} tone="amber" value={money(closing!.incomePending)} detail={finance.overdueReceivables.length ? <span className="font-bold text-[var(--red)]">{finance.overdueReceivables.length} vencida{finance.overdueReceivables.length > 1 ? 's' : ''}</span> : 'Nada vencido'} />
          <Kpi glow className="col-span-2 lg:col-span-1" label="Saldo geral em caixa" icon={<Landmark size={18} />} tone={finance.balance < 0 ? 'red' : undefined} value={money(finance.balance)} detail="Tudo o que já foi recebido menos o que foi pago" />
        </section>
      )}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(320px,1fr)]">
        <Panel title="Demandas por status" actions={<Link to="/quadro" className="pill no-underline">Abrir quadro</Link>}>
          {tasks.loading ? <Skeleton rows={2} /> : !total ? <EmptyState title="Nenhuma demanda ainda" text="As demandas criadas aparecem aqui por status." /> : (
            <div className="grid gap-4">
              <div className="flex h-3 overflow-hidden rounded-full bg-[var(--surface-2)]" role="img" aria-label={counts.map(item => `${STATUS[item.status].label}: ${item.count}`).join(', ')}>
                {counts.map(item => <span key={item.status} style={{ width: `${(item.count / total) * 100}%`, background: TONE_VAR[STATUS[item.status].tone] }} />)}
              </div>
              <ul className="flex flex-wrap gap-2">{counts.map(item => <li key={item.status}><Link to={item.status === 'atrasado' ? '/demandas?filtro=atrasadas' : '/demandas?filtro=todas'} className="inline-flex items-center gap-2 no-underline"><StatusBadge status={item.status} /><b className="text-[var(--ink)] tabular-nums">{item.count}</b></Link></li>)}</ul>
            </div>
          )}
        </Panel>
        <Panel title="Projetos em andamento" actions={<Link to="/projetos" className="pill no-underline">Ver projetos</Link>}>
          {!activeProjects.length ? <EmptyState title="Nenhum projeto ativo" /> : (
            <ul className="grid gap-3">{activeProjects.map(project => { const progress = projectProgress(project, tasks.rows, stages.rows); return (
              <li key={project.id} className="grid gap-1 border-t border-[var(--line)] pt-3 first:border-0 first:pt-0"><span className="flex justify-between gap-2"><strong className="truncate">{project.name}</strong><b className="tabular-nums">{progress.percent}%</b></span>
                <small className="text-[var(--muted)]">{lookups.clientName(project.client_id)}</small><progress className="h-1.5 w-full overflow-hidden rounded-full accent-[var(--brand)]" max={100} value={progress.percent} aria-label={`Progresso de ${project.name}`} /></li>
            ); })}</ul>
          )}
        </Panel>
      </div>
      {finance && <Panel title="Movimentação do mês" className="mt-4"><FinanceChart data={monthSeries(transactions.rows, month)} title="Movimentação semanal do mês" /></Panel>}
      {can.admin && activity.rows.length > 0 && (
        <Panel title="Atividade recente" className="mt-4">
          <ul className="grid">{activity.rows.map(item => <li key={item.id} className="flex justify-between gap-3 border-t border-[var(--line)] py-2 first:border-0"><span>{({ insert: 'Criou', update: 'Atualizou', delete: 'Excluiu' } as Record<string, string>)[item.action] || item.action} {item.summary || item.entity_type}</span><time className="shrink-0 text-[12px] text-[var(--muted)]">{dateTime(item.created_at)}</time></li>)}</ul>
        </Panel>
      )}
      {membership.role === 'client' && !tasks.loading && !tasks.rows.length && <Panel><EmptyState title="Seu espaço está pronto" text="Quando a equipe criar projetos e demandas para você, eles aparecem aqui." /></Panel>}
    </>
  );
}
