import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { useRecords } from '@/hooks/useRecords';
import { useLookups } from '@/hooks/useLookups';
import { RecordForm } from '@/components/RecordForm';
import { Button } from '@/components/ui/Button';
import { ErrorBanner, Skeleton } from '@/components/ui/Feedback';
import { PageHeader, Panel, Segmented } from '@/components/ui/Layout';
import { iso, today } from '@/utils/domain';
import { cn, date } from '@/utils/format';
import type { CalendarEvent, Lead, Task, Transaction } from '@/types';

type Kind = 'demanda' | 'entrega' | 'reuniao' | 'publicacao' | 'crm' | 'financeiro';
interface Item { id: string; day: string; time?: string | null; label: string; kind: Kind }
const KINDS: Record<Kind, { label: string; tone: string }> = {
  demanda: { label: 'Demandas', tone: 'blue' }, entrega: { label: 'Entregas de projeto', tone: 'purple' }, reuniao: { label: 'Reuniões', tone: 'cyan' },
  publicacao: { label: 'Publicações', tone: 'green' }, crm: { label: 'Contatos do CRM', tone: 'amber' }, financeiro: { label: 'Vencimentos', tone: 'orange' }
};
const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/** Agenda derivada dos registros de origem; reuniões são o único item próprio do calendário. */
export default function CalendarPage() {
  const { can } = useCurrentOrg();
  const notify = useToast();
  const lookups = useLookups();
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [view, setView] = useState<'mes' | 'agenda'>('mes');
  const [creating, setCreating] = useState<string | null>(null);
  const tasks = useRecords<Task>('tasks', { realtime: true });
  const events = useRecords<CalendarEvent>('events', { order: { column: 'event_date', ascending: true } });
  const leads = useRecords<Lead>('leads', { enabled: can.crm });
  const transactions = useRecords<Transaction>('transactions', { enabled: can.finance, match: { status: 'pending' } });

  const items = useMemo<Item[]>(() => [
    ...tasks.rows.filter(task => task.status !== 'cancelado').flatMap<Item>(task => {
      const scheduled = task.editorial?.scheduled_at || task.editorial?.published_at;
      return [
        ...(task.deadline ? [{ id: task.id, day: task.deadline, time: task.deadline_time, label: task.title, kind: 'demanda' as Kind }] : []),
        ...(scheduled ? [{ id: `${task.id}-pub`, day: scheduled.slice(0, 10), time: scheduled.slice(11, 16), label: task.title, kind: 'publicacao' as Kind }] : [])
      ];
    }),
    ...lookups.projects.filter(project => project.deadline).map((project): Item => ({ id: project.id, day: project.deadline!, label: project.name, kind: 'entrega' as Kind })),
    ...events.rows.map((event): Item => ({ id: event.id, day: event.event_date, time: event.event_time, label: event.title, kind: 'reuniao' as Kind })),
    ...leads.rows.filter(lead => lead.next_contact && !['fechado', 'perdido'].includes(lead.stage)).map((lead): Item => ({ id: lead.id, day: lead.next_contact!, label: lead.company, kind: 'crm' as Kind })),
    ...transactions.rows.filter(row => row.due_date).map((row): Item => ({ id: row.id, day: row.due_date!, label: row.description, kind: 'financeiro' as Kind }))
  ].sort((a, b) => `${a.day}${a.time || ''}`.localeCompare(`${b.day}${b.time || ''}`)), [tasks.rows, lookups.projects, events.rows, leads.rows, transactions.rows]);

  const first = new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1);
  const days = Array.from({ length: 42 }, (_, index) => iso(new Date(first.getFullYear(), first.getMonth(), index - first.getDay() + 1)));
  const shift = (amount: number) => { const next = new Date(first.getFullYear(), first.getMonth() + amount, 1); setMonth(iso(next).slice(0, 7)); };
  const monthItems = items.filter(item => item.day.startsWith(month));

  return (
    <>
      <PageHeader title="Calendário" description="Demandas, entregas, publicações, reuniões, contatos e vencimentos num só lugar."
        actions={can.edit('agenda') && <Button variant="primary" icon={<Plus size={17} />} onClick={() => setCreating(today())}>Nova reunião</Button>} />
      {(tasks.error || events.error) && <div className="mb-4"><ErrorBanner message={tasks.error || events.error} /></div>}
      <Panel>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex w-full items-center gap-1 sm:w-auto sm:gap-2">
            <Button iconOnly label="Mês anterior" icon={<ChevronLeft size={16} />} onClick={() => shift(-1)} />
            <strong className="min-w-0 flex-1 text-center first-letter:uppercase sm:min-w-40 sm:flex-none">{first.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</strong>
            <Button iconOnly label="Próximo mês" icon={<ChevronRight size={16} />} onClick={() => shift(1)} />
            <Button variant="ghost" onClick={() => setMonth(today().slice(0, 7))}>Hoje</Button>
          </div>
          <Segmented label="Visualização" value={view} onChange={setView} options={[{ value: 'mes', label: 'Mês' }, { value: 'agenda', label: 'Agenda' }]} />
        </div>
        <ul className="mb-4 flex flex-wrap gap-3 text-[12px]" aria-label="Legenda">{Object.entries(KINDS).map(([kind, meta]) => <li key={kind} className={`badge tone-${meta.tone}`}>{meta.label}</li>)}</ul>
        {tasks.loading ? <Skeleton rows={6} /> : view === 'agenda' ? (
          <ul className="grid">{monthItems.length ? monthItems.map(item => (
            <li key={`${item.kind}-${item.id}`} className="flex flex-wrap items-center gap-3 border-t border-[var(--line)] py-2 first:border-0">
              <time className="w-28 tabular-nums text-[var(--muted)]">{date(item.day)} {item.time?.slice(0, 5)}</time><span className={`badge tone-${KINDS[item.kind].tone}`}>{KINDS[item.kind].label}</span><span>{item.label}</span>
            </li>
          )) : <li className="py-8 text-center text-[var(--muted)]">Nada agendado neste mês.</li>}</ul>
        ) : (
          <div className="grid grid-cols-7 overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--line)] [gap:1px]">
            {WEEKDAYS.map(day => <div key={day} className="bg-[var(--bg)] p-2 text-center text-[12px] font-bold text-[var(--muted)]">{day}</div>)}
            {days.map(day => {
              const list = items.filter(item => item.day === day);
              return (
                <div key={day} className={cn('min-h-24 bg-[var(--surface-1)] p-1.5 max-sm:min-h-14', !day.startsWith(month) && 'bg-[var(--bg)] opacity-60', day === today() && '!bg-[var(--accent-soft)]')}>
                  <button type="button" disabled={!can.edit('agenda')} onClick={() => setCreating(day)} aria-label={`${date(day)}, ${list.length} itens${can.edit('agenda') ? '. Criar reunião' : ''}`}
                    className={cn('mb-1 grid size-7 place-items-center rounded-lg text-[13px] font-bold', day === today() && 'bg-[var(--brand)] text-[var(--on-brand)]')}>{Number(day.slice(-2))}</button>
                  <div className="grid gap-1 max-sm:hidden">
                    {list.slice(0, 3).map(item => <span key={`${item.kind}-${item.id}`} className={`badge tone-${KINDS[item.kind].tone} !block truncate !rounded-md text-left`} title={item.label}>{item.time ? `${item.time.slice(0, 5)} ` : ''}{item.label}</span>)}
                    {list.length > 3 && <small className="text-[var(--muted)]">+{list.length - 3}</small>}
                  </div>
                  {list.length > 0 && <span className="block size-1.5 rounded-full bg-[var(--brand)] sm:hidden" aria-hidden />}
                </div>
              );
            })}
          </div>
        )}
      </Panel>
      {creating && <RecordForm open title="Nova reunião" onClose={() => setCreating(null)} initial={{ event_date: creating }}
        fields={[{ name: 'title', label: 'Assunto', required: true, full: true }, { name: 'event_date', label: 'Data', type: 'date', required: true }, { name: 'event_time', label: 'Horário', type: 'time' }, { name: 'client_id', label: 'Cliente', type: 'select', options: lookups.clientOptions }, { name: 'notes', label: 'Pauta', type: 'textarea' }]}
        onSubmit={async values => { await events.insert(values as Partial<CalendarEvent>); notify('Reunião agendada'); }} />}
    </>
  );
}
