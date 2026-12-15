import { useMemo, useState, type DragEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Briefcase, CalendarDays, ChevronLeft, ChevronRight, FolderKanban, GripVertical, Image, ListTodo, Plus, Trash2, Users, Wallet, type LucideIcon } from 'lucide-react';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { useRecords } from '@/hooks/useRecords';
import { useLookups } from '@/hooks/useLookups';
import { useConfirm } from '@/components/ui/Confirm';
import { RecordForm } from '@/components/RecordForm';
import { Button } from '@/components/ui/Button';
import { ErrorBanner, Skeleton } from '@/components/ui/Feedback';
import { PageHeader, Panel, Segmented } from '@/components/ui/Layout';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { displayStatus, iso, today } from '@/utils/domain';
import { cn, date } from '@/utils/format';
import { useTasks } from '@/features/tasks/useTasks';
import { TaskForm } from '@/features/tasks/TaskForm';
import type { CalendarEvent, Lead, Project, Task, Transaction } from '@/types';

type Kind = 'demanda' | 'entrega' | 'reuniao' | 'publicacao' | 'crm' | 'receber' | 'pagar';
interface Item { key: string; id: string; day: string; time?: string | null; label: string; kind: Kind; task?: Task; late?: boolean }
const KINDS: Record<Kind, { label: string; tone: string; icon: LucideIcon }> = {
  demanda: { label: 'Demandas', tone: 'blue', icon: ListTodo },
  entrega: { label: 'Entregas de projeto', tone: 'purple', icon: FolderKanban },
  reuniao: { label: 'Reuniões', tone: 'cyan', icon: Users },
  publicacao: { label: 'Publicações', tone: 'orange', icon: Image },
  crm: { label: 'Contatos do CRM', tone: 'amber', icon: Briefcase },
  receber: { label: 'A receber', tone: 'green', icon: Wallet },
  pagar: { label: 'A pagar', tone: 'red', icon: Wallet }
};
const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const EVENT_FIELDS = (clientOptions: Array<{ value: string; label: string }>) => [
  { name: 'title', label: 'Assunto', required: true, full: true }, { name: 'event_date', label: 'Data', type: 'date' as const, required: true },
  { name: 'event_time', label: 'Horário', type: 'time' as const }, { name: 'client_id', label: 'Cliente', type: 'select' as const, options: clientOptions },
  { name: 'notes', label: 'Pauta', type: 'textarea' as const }
];

/**
 * Agenda derivada dos registros de origem; reuniões são o único item próprio do calendário.
 * Clique abre o registro; arrastar para outro dia muda o prazo/vencimento na origem (com desfazer).
 */
export default function CalendarPage() {
  const { can } = useCurrentOrg();
  const notify = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const lookups = useLookups();
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [view, setView] = useState<'mes' | 'agenda'>('mes');
  const [selected, setSelected] = useState(() => today());
  const [creating, setCreating] = useState<string | null>(null);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [dragging, setDragging] = useState<Item | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const tasks = useTasks();
  const events = useRecords<CalendarEvent>('events', { order: { column: 'event_date', ascending: true } });
  const projects = useRecords<Project>('projects', { select: 'id, name, deadline, status, organization_id, created_at, archived_at' });
  const leads = useRecords<Lead>('leads', { enabled: can.crm });
  const transactions = useRecords<Transaction>('transactions', { enabled: can.finance, match: { status: 'pending' } });

  const items = useMemo<Item[]>(() => [
    ...tasks.rows.filter(task => task.status !== 'cancelado').flatMap<Item>(task => {
      const scheduled = task.editorial?.scheduled_at || task.editorial?.published_at;
      return [
        ...(task.deadline ? [{ key: `demanda-${task.id}`, id: task.id, day: task.deadline, time: task.deadline_time, label: task.title, kind: 'demanda' as Kind, task, late: displayStatus(task) === 'atrasado' }] : []),
        ...(scheduled ? [{ key: `pub-${task.id}`, id: task.id, day: scheduled.slice(0, 10), time: scheduled.slice(11, 16), label: task.title, kind: 'publicacao' as Kind, task }] : [])
      ];
    }),
    ...projects.rows.filter(project => project.deadline && project.status !== 'cancelado').map((project): Item => ({ key: `entrega-${project.id}`, id: project.id, day: project.deadline!, label: project.name, kind: 'entrega' })),
    ...events.rows.map((event): Item => ({ key: `reuniao-${event.id}`, id: event.id, day: event.event_date, time: event.event_time, label: event.title, kind: 'reuniao' })),
    ...leads.rows.filter(lead => lead.next_contact && !['fechado', 'perdido'].includes(lead.stage)).map((lead): Item => ({ key: `crm-${lead.id}`, id: lead.id, day: lead.next_contact!, label: lead.company, kind: 'crm' })),
    ...transactions.rows.filter(row => row.due_date && (row.type === 'income' || row.type === 'expense')).map((row): Item => ({ key: `tx-${row.id}`, id: row.id, day: row.due_date!, label: row.description, kind: row.type === 'income' ? 'receber' : 'pagar', late: row.due_date! < today() }))
  ].sort((a, b) => `${a.day}${a.time || ''}`.localeCompare(`${b.day}${b.time || ''}`)), [tasks.rows, projects.rows, events.rows, leads.rows, transactions.rows]);

  const byDay = useMemo(() => {
    const map = new Map<string, Item[]>();
    for (const item of items) map.set(item.day, [...(map.get(item.day) || []), item]);
    return map;
  }, [items]);

  const first = new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1);
  const days = Array.from({ length: 42 }, (_, index) => iso(new Date(first.getFullYear(), first.getMonth(), index - first.getDay() + 1)));
  const shift = (amount: number) => { const next = new Date(first.getFullYear(), first.getMonth() + amount, 1); setMonth(iso(next).slice(0, 7)); };
  const monthItems = items.filter(item => item.day.startsWith(month));

  /** Quem pode mover cada tipo de item (a RLS confirma no banco). */
  const movable = (item: Item) => item.kind === 'demanda' ? can.edit('demandas') : item.kind === 'reuniao' ? can.edit('agenda') : item.kind === 'entrega' ? can.manage
    : item.kind === 'receber' || item.kind === 'pagar' ? can.editFinance : item.kind === 'crm' ? can.edit('crm') : false;

  const open = (item: Item) => {
    if (item.task) { setEditingTask(item.task); return; }
    if (item.kind === 'reuniao') { setEditingEvent(events.rows.find(event => event.id === item.id) || null); return; }
    navigate(item.kind === 'entrega' ? '/projetos' : item.kind === 'crm' ? '/crm' : '/financeiro');
  };

  const move = async (item: Item, day: string) => {
    if (item.day === day) return;
    const apply = async (target: string) => {
      if (item.kind === 'demanda') await tasks.update(item.id, { deadline: target });
      else if (item.kind === 'reuniao') await events.update(item.id, { event_date: target });
      else if (item.kind === 'entrega') await projects.update(item.id, { deadline: target });
      else if (item.kind === 'crm') await leads.update(item.id, { next_contact: target });
      else if (item.kind === 'receber' || item.kind === 'pagar') await transactions.update(item.id, { due_date: target });
    };
    try {
      await apply(day);
      notify(`“${item.label}” movido para ${date(day)}`, { undo: async () => { try { await apply(item.day); } catch (error) { notify((error as Error).message, { error: true }); } } });
    } catch (error) { notify((error as Error).message, { error: true }); }
  };

  const onDrop = (day: string) => (event: DragEvent) => {
    event.preventDefault();
    setOver(null);
    if (dragging) void move(dragging, day);
    setDragging(null);
  };

  // Função de renderização (não componente) para o botão não ser recriado no meio do arraste.
  const chip = (item: Item, compact = false) => {
    const meta = KINDS[item.kind];
    const canMove = movable(item);
    return (
      <button key={item.key} type="button" draggable={canMove} onClick={() => open(item)}
        onDragStart={event => { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', item.key); setDragging(item); }}
        onDragEnd={() => { setDragging(null); setOver(null); }}
        title={`${meta.label}: ${item.label}${canMove ? ' — arraste para outro dia' : ''}`}
        className={cn(`badge tone-${item.late ? 'red' : meta.tone} !flex w-full min-w-0 !justify-start !rounded-md text-left hover:brightness-110`, compact ? '!px-1.5 !py-0.5 text-[11.5px]' : '!py-1.5', canMove && 'cursor-grab active:cursor-grabbing', dragging?.key === item.key && 'opacity-40')}>
        <meta.icon size={12} className="shrink-0" aria-hidden />
        <span className="truncate">{item.time ? `${item.time.slice(0, 5)} ` : ''}{item.label}</span>
      </button>
    );
  };

  const selectedItems = byDay.get(selected) || [];

  return (
    <>
      <PageHeader title="Calendário" description="Clique para abrir. Arraste demandas, reuniões, entregas e vencimentos para outro dia para mudar a data."
        actions={can.edit('agenda') && <Button variant="primary" icon={<Plus size={17} />} onClick={() => setCreating(selected || today())}>Nova reunião</Button>} />
      {(tasks.error || events.error) && <div className="mb-4"><ErrorBanner message={tasks.error || events.error} /></div>}
      <Panel>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex w-full items-center gap-1 sm:w-auto sm:gap-2">
            <Button iconOnly label="Mês anterior" icon={<ChevronLeft size={16} />} onClick={() => shift(-1)} />
            <strong className="min-w-0 flex-1 text-center font-display text-[17px] font-medium first-letter:uppercase sm:min-w-44 sm:flex-none">{first.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</strong>
            <Button iconOnly label="Próximo mês" icon={<ChevronRight size={16} />} onClick={() => shift(1)} />
            <Button variant="ghost" onClick={() => { setMonth(today().slice(0, 7)); setSelected(today()); }}>Hoje</Button>
          </div>
          <Segmented label="Visualização" value={view} onChange={setView} options={[{ value: 'mes', label: 'Mês' }, { value: 'agenda', label: 'Lista' }]} />
        </div>
        <ul className="mb-4 flex flex-wrap gap-2 text-[12px]" aria-label="Legenda">
          {Object.entries(KINDS).map(([kind, meta]) => <li key={kind} className={`badge tone-${meta.tone}`}><meta.icon size={12} aria-hidden />{meta.label}</li>)}
          <li className="badge tone-red">Vermelho = atrasado / vencido</li>
        </ul>
        {tasks.loading ? <Skeleton rows={6} /> : view === 'agenda' ? (
          <ul className="grid">{monthItems.length ? monthItems.map(item => (
            <li key={item.key} className="grid grid-cols-[88px_minmax(0,1fr)] items-center gap-3 border-t border-[var(--line)] py-2 first:border-0 sm:grid-cols-[110px_minmax(0,1fr)_auto]">
              <time className="tabular-nums text-[var(--muted)]">{date(item.day).slice(0, 5)} {item.time?.slice(0, 5)}</time>
              {chip(item)}
              {item.task && <span className="max-sm:hidden"><StatusBadge status={displayStatus(item.task)} /></span>}
            </li>
          )) : <li className="py-8 text-center text-[var(--muted)]">Nada agendado neste mês.</li>}</ul>
        ) : (
          <>
            <div className="grid grid-cols-7 overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--line)] [gap:1px]">
              {WEEKDAYS.map(day => <div key={day} className="bg-[var(--bg)] p-2 text-center text-[12px] font-bold text-[var(--muted)]">{day}</div>)}
              {days.map(day => {
                const list = byDay.get(day) || [];
                const outside = !day.startsWith(month);
                return (
                  <div key={day} onDragOver={event => { if (dragging) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; if (over !== day) setOver(day); } }}
                    onDragLeave={() => setOver(current => current === day ? null : current)} onDrop={onDrop(day)}
                    className={cn('min-h-28 min-w-0 bg-[var(--surface-1)] p-1.5 transition-colors max-sm:min-h-16', outside && 'bg-[var(--bg)] opacity-60', day === today() && '!bg-[var(--accent-soft)]',
                      selected === day && 'outline-2 -outline-offset-2 outline-[var(--accent)]', over === day && '!bg-[var(--tone-blue-bg)] outline-2 -outline-offset-2 outline-dashed outline-[var(--blue)]')}>
                    <button type="button" onClick={() => setSelected(day)} onDoubleClick={() => can.edit('agenda') && setCreating(day)} aria-pressed={selected === day}
                      aria-label={`${date(day)}, ${list.length} ${list.length === 1 ? 'item' : 'itens'}`}
                      className={cn('mb-1 grid size-8 place-items-center rounded-lg text-[13px] font-bold hover:bg-[var(--hover)] max-sm:w-full max-sm:h-auto max-sm:min-h-12 max-sm:content-start max-sm:gap-1', day === today() && 'bg-[var(--brand)] text-[var(--on-brand)] hover:bg-[var(--brand-hover)] max-sm:bg-transparent max-sm:text-[var(--accent)]')}>
                      {Number(day.slice(-2))}
                      {list.length > 0 && <span className="flex justify-center gap-0.5 sm:hidden" aria-hidden>{list.slice(0, 3).map(item => <span key={item.key} className="size-1.5 rounded-full" style={{ background: `var(--${item.late ? 'red' : KINDS[item.kind].tone})` }} />)}</span>}
                    </button>
                    <div className="grid gap-1 max-sm:hidden">
                      {list.slice(0, 3).map(item => chip(item, true))}
                      {list.length > 3 && <button type="button" className="rounded px-1 text-left text-[12px] text-[var(--muted)] hover:text-[var(--ink)]" onClick={() => setSelected(day)}>+{list.length - 3} mais</button>}
                    </div>
                  </div>
                );
              })}
            </div>
            <section className="mt-4 rounded-2xl border border-[var(--line)] bg-[var(--surface-1)] p-3" aria-labelledby="day-title">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h2 id="day-title" className="flex items-center gap-2 text-[17px]"><CalendarDays size={17} aria-hidden />{new Date(`${selected}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
                {can.edit('agenda') && <Button variant="ghost" icon={<Plus size={16} />} onClick={() => setCreating(selected)}>Reunião neste dia</Button>}
              </div>
              {selectedItems.length ? (
                <ul className="grid gap-1.5">{selectedItems.map(item => (
                  <li key={item.key} className="flex items-center gap-2">
                    {movable(item) && <GripVertical size={14} className="shrink-0 text-[var(--subtle)] max-sm:hidden" aria-hidden />}
                    <div className="min-w-0 flex-1">{chip(item)}</div>
                    {item.task && <span className="max-sm:hidden"><StatusBadge status={displayStatus(item.task)} /></span>}
                  </li>
                ))}</ul>
              ) : <p className="py-3 text-[var(--muted)]">Nada neste dia.</p>}
            </section>
          </>
        )}
      </Panel>
      {creating && <RecordForm open title="Nova reunião" onClose={() => setCreating(null)} initial={{ event_date: creating }} fields={EVENT_FIELDS(lookups.clientOptions)}
        onSubmit={async values => { await events.insert(values as Partial<CalendarEvent>); notify('Reunião agendada'); }} />}
      {editingEvent && (
        <RecordForm key={editingEvent.id} open title="Editar reunião" onClose={() => setEditingEvent(null)} initial={editingEvent} fields={EVENT_FIELDS(lookups.clientOptions)}
          extraActions={can.edit('agenda') && <Button variant="ghost" className="mr-auto" icon={<Trash2 size={15} />} onClick={async () => {
            const target = editingEvent;
            if (!await confirm({ title: 'Excluir reunião?', message: `“${target.title}” sai do calendário.` })) return;
            try { await events.remove(target.id); setEditingEvent(null); notify('Reunião excluída'); } catch (error) { notify((error as Error).message, { error: true }); }
          }}>Excluir</Button>}
          onSubmit={async values => { await events.update(editingEvent.id, values as Partial<CalendarEvent>); notify('Reunião atualizada'); }} />
      )}
      {editingTask && <TaskForm task={editingTask} onClose={() => setEditingTask(null)} onSave={values => tasks.save(editingTask, values)} />}
    </>
  );
}
