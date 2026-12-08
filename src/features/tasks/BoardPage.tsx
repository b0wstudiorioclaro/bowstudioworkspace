import { useState, type DragEvent } from 'react';
import { Plus } from 'lucide-react';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useLookups } from '@/hooks/useLookups';
import { Button } from '@/components/ui/Button';
import { ErrorBanner, Skeleton } from '@/components/ui/Feedback';
import { PageHeader } from '@/components/ui/Layout';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { isOverdue } from '@/utils/domain';
import { date, cn } from '@/utils/format';
import { STATUS, WORK_STATUSES } from '@/utils/labels';
import type { Task, WorkStatus } from '@/types';
import { TaskForm } from '@/features/tasks/TaskForm';
import { useTasks } from '@/features/tasks/useTasks';

const LANES = WORK_STATUSES.filter(status => status !== 'cancelado');

/** Quadro geral: arrastar muda o status; o seletor do cartão é a alternativa por teclado. */
export default function BoardPage() {
  const { can } = useCurrentOrg();
  const tasks = useTasks();
  const lookups = useLookups();
  const [over, setOver] = useState<WorkStatus | null>(null);
  const [editing, setEditing] = useState<Task | null | undefined>(undefined);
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
        actions={can.manage && <Button variant="primary" icon={<Plus size={17} />} onClick={() => setEditing(null)}>Nova demanda</Button>} />
      {tasks.error && <div className="mb-4"><ErrorBanner message={tasks.error} onRetry={tasks.reload} /></div>}
      {tasks.loading ? <Skeleton rows={6} /> : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] items-start gap-3">
          {LANES.map(status => {
            const items = open.filter(task => task.status === status);
            return (
              <section key={status} aria-label={STATUS[status].label} onDragOver={event => { event.preventDefault(); setOver(status); }} onDragLeave={() => setOver(null)} onDrop={event => drop(event, status)}
                className={cn('panel !p-3 transition-colors', over === status && '!border-[var(--brand)]')}>
                <h2 className="mb-2 flex items-center justify-between text-[15px]"><StatusBadge status={status} /><span className="text-[13px] text-[var(--muted)]">{items.length}</span></h2>
                <div className="grid gap-2">
                  {items.map(task => (
                    <article key={task.id} draggable={can.manage || can.staff} onDragStart={event => event.dataTransfer.setData('text/plain', task.id)}
                      className="grid cursor-grab gap-2 rounded-2xl border border-[var(--outline)] bg-[var(--surface-1)] p-3 active:cursor-grabbing">
                      <button type="button" className="text-left font-bold hover:underline" onClick={() => can.manage && setEditing(task)}>{task.title}</button>
                      <small className="text-[var(--muted)]">{lookups.clientName(task.client_id)} · {lookups.memberName(task.assigned_to)}</small>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[12px] tabular-nums text-[var(--muted)]">{date(task.deadline)}</span>
                        {isOverdue(task) && <StatusBadge status="atrasado" />}
                      </div>
                      <label className="sr-only" htmlFor={`board-${task.id}`}>Mover {task.title}</label>
                      <select id={`board-${task.id}`} className="control !min-h-8 !py-1 text-[13px]" value={task.status} onChange={event => void tasks.changeStatus(task, event.target.value as WorkStatus)}>
                        {WORK_STATUSES.map(value => <option key={value} value={value}>{STATUS[value].label}</option>)}
                      </select>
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
