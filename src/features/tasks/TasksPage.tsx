import { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useAuth } from '@/contexts/AuthContext';
import { useLookups } from '@/hooks/useLookups';
import { Button } from '@/components/ui/Button';
import { DataTable, emptyRows, type Column } from '@/components/ui/DataTable';
import { ErrorBanner } from '@/components/ui/Feedback';
import { PageHeader, Panel, Segmented } from '@/components/ui/Layout';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { displayStatus, isOpenStatus, isOverdue, shiftDay, today } from '@/utils/domain';
import { date } from '@/utils/format';
import { PRIORITY, STATUS, WORK_STATUSES } from '@/utils/labels';
import type { Task, WorkStatus } from '@/types';
import { TaskForm } from '@/features/tasks/TaskForm';
import { useTasks } from '@/features/tasks/useTasks';

type View = 'abertas' | 'minhas' | 'atrasadas' | 'semana' | 'todas';

export default function TasksPage() {
  const { can } = useCurrentOrg();
  const { user } = useAuth();
  const tasks = useTasks();
  const lookups = useLookups();
  const [params] = useSearchParams();
  const [view, setView] = useState<View>(() => params.get('filtro') as View || 'abertas');
  const [client, setClient] = useState('');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Task | null | undefined>(() => params.get('tarefa') ? undefined : undefined);
  const mine = useMemo(() => new Set(lookups.team.filter(member => member.user_id === user?.id).map(member => member.id)), [lookups.team, user]);

  const rows = useMemo(() => tasks.rows.filter(task => {
    if (client && task.client_id !== client) return false;
    if (query && !`${task.title} ${task.category}`.toLowerCase().includes(query.toLowerCase())) return false;
    if (view === 'abertas') return isOpenStatus(task.status);
    if (view === 'minhas') return isOpenStatus(task.status) && Boolean(task.assigned_to && mine.has(task.assigned_to));
    if (view === 'atrasadas') return isOverdue(task);
    if (view === 'semana') return isOpenStatus(task.status) && Boolean(task.deadline && task.deadline >= today() && task.deadline <= shiftDay(today(), 7));
    return true;
  }), [tasks.rows, client, query, view, mine]);

  const columns: Array<Column<Task>> = [
    { key: 'title', label: 'Demanda', render: task => <button type="button" className="text-left font-bold text-[var(--ink)] hover:underline" onClick={() => can.manage && setEditing(task)}>{task.title}<small className="block font-normal text-[var(--muted)]">{task.category}</small></button> },
    { key: 'client', label: 'Cliente', render: task => lookups.clientName(task.client_id) },
    { key: 'owner', label: 'Responsável', render: task => lookups.memberName(task.assigned_to) },
    { key: 'priority', label: 'Prioridade', render: task => PRIORITY[task.priority] },
    { key: 'deadline', label: 'Prazo', render: task => <span className="tabular-nums">{date(task.deadline)}{task.deadline_time ? ` ${task.deadline_time.slice(0, 5)}` : ''}</span> },
    { key: 'status', label: 'Status', render: task => can.client ? <StatusBadge status={displayStatus(task)} /> : (
      <div className="flex flex-wrap items-center gap-2">
        {isOverdue(task) && <StatusBadge status="atrasado" />}
        <label className="sr-only" htmlFor={`status-${task.id}`}>Status de {task.title}</label>
        <select id={`status-${task.id}`} className="control !min-h-9 !w-auto !py-1" value={task.status} onChange={event => void tasks.changeStatus(task, event.target.value as WorkStatus)}>
          {WORK_STATUSES.map(value => <option key={value} value={value}>{STATUS[value].label}</option>)}
        </select>
      </div>
    ) },
    ...(can.manage ? [{ key: 'actions', label: 'Ações', className: 'w-px', render: (task: Task) => (
      <div className="flex gap-1"><Button variant="ghost" iconOnly label={`Editar ${task.title}`} icon={<Pencil size={16} />} onClick={() => setEditing(task)} />
        <Button variant="ghost" iconOnly label={`Excluir ${task.title}`} icon={<Trash2 size={16} />} onClick={() => void tasks.destroy(task)} /></div>
    ) }] : [])
  ];

  return (
    <>
      <PageHeader title="Demandas" description={can.client ? 'Acompanhe as demandas dos seus projetos.' : 'Prazos, responsáveis e andamento de todas as entregas.'}
        actions={can.manage && <Button variant="primary" icon={<Plus size={17} />} onClick={() => setEditing(null)}>Nova demanda</Button>} />
      {tasks.error && <div className="mb-4"><ErrorBanner message={tasks.error} onRetry={tasks.reload} /></div>}
      <Panel>
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <Segmented label="Filtros salvos" value={view} onChange={setView} options={[{ value: 'abertas', label: 'Abertas' }, ...(can.client ? [] : [{ value: 'minhas' as View, label: 'Minhas' }]), { value: 'atrasadas', label: 'Atrasadas' }, { value: 'semana', label: 'Desta semana' }, { value: 'todas', label: 'Todas' }]} />
          <input className="control max-w-56" aria-label="Buscar demanda" placeholder="Buscar" value={query} onChange={event => setQuery(event.target.value)} />
          {!can.client && <select className="control max-w-56" aria-label="Filtrar por cliente" value={client} onChange={event => setClient(event.target.value)}><option value="">Todos os clientes</option>{lookups.clientOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select>}
        </div>
        <DataTable rows={rows} columns={columns} loading={tasks.loading} caption="Demandas"
          empty={emptyRows(view === 'atrasadas' ? 'Nenhuma demanda atrasada' : 'Nenhuma demanda nesta lista', 'Ajuste os filtros ou crie uma nova demanda.')} />
      </Panel>
      {editing !== undefined && <TaskForm key={editing?.id || 'new'} task={editing} onClose={() => setEditing(undefined)} onSave={values => tasks.save(editing, values)} />}
    </>
  );
}
