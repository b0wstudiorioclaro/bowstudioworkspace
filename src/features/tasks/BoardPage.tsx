import { useState, type DragEvent } from 'react';
import { ChevronDown, ChevronsDownUp, ChevronsUpDown, Plus } from 'lucide-react';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useLookups } from '@/hooks/useLookups';
import { Button } from '@/components/ui/Button';
import { ErrorBanner, Skeleton } from '@/components/ui/Feedback';
import { PageHeader } from '@/components/ui/Layout';
import { StatusBadge, StatusSelect } from '@/components/ui/StatusBadge';
import { isOverdue } from '@/utils/domain';
import { date, cn } from '@/utils/format';
import { STATUS, WORK_STATUSES } from '@/utils/labels';
import type { Task, WorkStatus } from '@/types';
import { TaskForm } from '@/features/tasks/TaskForm';
import { useTasks } from '@/features/tasks/useTasks';

const LANES = WORK_STATUSES.filter(status => status !== 'cancelado');
const KEY = 'bow-board-collapsed';
/** Colunas minimizadas ficam salvas neste aparelho. Sem preferência, o celular abre com tudo minimizado (só os totais). */
const initialCollapsed = (): WorkStatus[] => {
  try { const saved = localStorage.getItem(KEY); if (saved) return JSON.parse(saved) as WorkStatus[]; } catch { /* preferência inválida */ }
  return window.matchMedia('(max-width: 639px)').matches ? [...LANES] : [];
};

/** Quadro geral: arrastar muda o status; o seletor do cartão é a alternativa por teclado. */
export default function BoardPage() {
  const { can } = useCurrentOrg();
  const tasks = useTasks();
  const lookups = useLookups();
  const [over, setOver] = useState<WorkStatus | null>(null);
  const [editing, setEditing] = useState<Task | null | undefined>(undefined);
  const [collapsed, setCollapsed] = useState<WorkStatus[]>(initialCollapsed);
  const keep = (next: WorkStatus[]) => { setCollapsed(next); try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* sem armazenamento */ } };
  const toggle = (status: WorkStatus) => keep(collapsed.includes(status) ? collapsed.filter(item => item !== status) : [...collapsed, status]);
  const allCollapsed = LANES.every(status => collapsed.includes(status));
  const open = tasks.rows.filter(task => !task.archived_at);

  const drop = (event: DragEvent, status: WorkStatus) => {
    event.preventDefault();
    setOver(null);
    const task = open.find(item => item.id === event.dataTransfer.getData('text/plain'));
    if (task && task.status !== status) void tasks.changeStatus(task, status);
  };

  return (
    <>
      <PageHeader title="Quadro geral" description="Arraste os cartões entre as colunas ou mude o status pelo seletor."
        actions={<>
          <Button icon={allCollapsed ? <ChevronsUpDown size={16} /> : <ChevronsDownUp size={16} />} onClick={() => keep(allCollapsed ? [] : [...LANES])}>{allCollapsed ? 'Expandir colunas' : 'Minimizar colunas'}</Button>
          {can.manage && <Button variant="primary" icon={<Plus size={17} />} onClick={() => setEditing(null)}>Nova demanda</Button>}
        </>} />
      {tasks.error && <div className="mb-4"><ErrorBanner message={tasks.error} onRetry={tasks.reload} /></div>}
      {tasks.loading ? <Skeleton rows={6} /> : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] items-start gap-3">
          {LANES.map(status => {
            const items = open.filter(task => task.status === status);
            const folded = collapsed.includes(status);
            return (
              <section key={status} aria-label={STATUS[status].label} onDragOver={event => { event.preventDefault(); setOver(status); }} onDragLeave={() => setOver(null)} onDrop={event => drop(event, status)}
                className={cn(`panel tone-${STATUS[status].tone} !p-3 transition-colors border-t-[3px] !border-t-[var(--tone-fg)]`, over === status && '!bg-[var(--tone-bg)] outline-2 outline-dashed outline-[var(--tone-fg)]')}>
                <h2 className="text-[15px]">
                  <button type="button" aria-expanded={!folded} aria-controls={`lane-${status}`} onClick={() => toggle(status)} title={folded ? 'Expandir coluna' : 'Minimizar coluna'}
                    className="flex min-h-10 w-full items-center justify-between gap-2 rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tone-fg)]">
                    <StatusBadge status={status} />
                    <span className="flex items-center gap-2 text-[13px] text-[var(--muted)] tabular-nums">{items.length}<ChevronDown size={16} aria-hidden className={cn('transition-transform duration-200 motion-reduce:transition-none', folded && '-rotate-90')} /></span>
                  </button>
                </h2>
                <div id={`lane-${status}`} hidden={folded} className="mt-2 grid gap-2">
                  {items.map(task => (
                    <article key={task.id} draggable={can.manage || can.staff} onDragStart={event => event.dataTransfer.setData('text/plain', task.id)}
                      className="grid cursor-grab gap-2 rounded-2xl border border-[var(--outline)] bg-[var(--surface-1)] p-3 active:cursor-grabbing">
                      <button type="button" className="text-left font-bold hover:underline" onClick={() => can.manage && setEditing(task)}>{task.title}</button>
                      <small className="text-[var(--muted)]">{lookups.clientName(task.client_id)} · {lookups.memberName(task.assigned_to)}</small>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[12px] tabular-nums text-[var(--muted)]">{date(task.deadline)}</span>
                        {isOverdue(task) && <StatusBadge status="atrasado" />}
                      </div>
                      <StatusSelect compact className="w-full" label={`Status de ${task.title}`} value={task.status} onChange={status => void tasks.changeStatus(task, status)} />
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
      {editing !== undefined && <TaskForm key={editing?.id || 'new'} task={editing} onClose={() => setEditing(undefined)} onSave={values => tasks.save(editing, values)} />}
    </>
  );
}
