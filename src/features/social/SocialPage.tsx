import { useMemo, useState } from 'react';
import { CheckCircle2, Pencil, Plus } from 'lucide-react';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { useLookups } from '@/hooks/useLookups';
import { useTasks } from '@/features/tasks/useTasks';
import { RecordForm } from '@/components/RecordForm';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/ui/Feedback';
import { PageHeader, Panel, Segmented } from '@/components/ui/Layout';
import { Badge, StatusBadge } from '@/components/ui/StatusBadge';
import { displayStatus } from '@/utils/domain';
import { dateTime } from '@/utils/format';
import type { Task } from '@/types';

const STAGES = ['Planejamento', 'Criação', 'Revisão', 'Aprovação', 'Agendamento', 'Publicação'];
const FORMATS = ['Feed', 'Carrossel', 'Stories', 'Reels'];

/** Calendário editorial: cada conteúdo é uma demanda com dados editoriais. Registrar a publicação conclui a demanda. */
export default function SocialPage() {
  const { can } = useCurrentOrg();
  const notify = useToast();
  const lookups = useLookups();
  const tasks = useTasks();
  const [stage, setStage] = useState('todas');
  const [editing, setEditing] = useState<Task | null | undefined>(undefined);
  const contents = useMemo(() => tasks.rows.filter(task => task.editorial || task.category === 'Social Media')
    .filter(task => stage === 'todas' || (task.editorial?.stage || 'Planejamento') === stage)
    .sort((a, b) => (a.editorial?.scheduled_at || a.deadline || '9999').localeCompare(b.editorial?.scheduled_at || b.deadline || '9999')), [tasks.rows, stage]);

  const publish = async (task: Task) => {
    try {
      await tasks.update(task.id, { status: 'concluido', completed_at: new Date().toISOString(), editorial: { ...task.editorial, stage: 'Publicação', published_at: new Date().toISOString() } });
      notify('Publicação registrada e demanda concluída');
    } catch (error) { notify((error as Error).message, { error: true }); }
  };

  return (
    <>
      <PageHeader title="Social Media" description="Planejamento editorial por etapa, com prévia da legenda e data de publicação."
        actions={(can.edit('social') && can.manage) && <Button variant="primary" icon={<Plus size={17} />} onClick={() => setEditing(null)}>Planejar conteúdo</Button>} />
      {tasks.error && <div className="mb-4"><ErrorBanner message={tasks.error} onRetry={tasks.reload} /></div>}
      <div className="mb-4 overflow-x-auto"><Segmented label="Etapa" value={stage} onChange={setStage} options={[{ value: 'todas', label: 'Todas' }, ...STAGES.map(value => ({ value, label: value }))]} /></div>
      {tasks.loading ? <Skeleton rows={5} /> : !contents.length ? <Panel><EmptyState title="Nenhum conteúdo nesta etapa" text="Planeje um conteúdo para começar o calendário editorial." /></Panel> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {contents.map(task => (
            <Panel key={task.id}>
              <article className="grid gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2"><Badge tone="purple">{task.editorial?.type || 'Feed'}</Badge><StatusBadge status={displayStatus(task)} /></div>
                <h3>{task.title}</h3>
                <small className="text-[var(--muted)]">{lookups.clientName(task.client_id)} · {task.editorial?.stage || 'Planejamento'} · {task.editorial?.scheduled_at ? `Agendado para ${dateTime(task.editorial.scheduled_at)}` : 'Sem data de publicação'}</small>
                {task.editorial?.copy && <p className="line-clamp-4 rounded-2xl bg-[var(--surface-2)] p-3 text-[13px] whitespace-pre-line">{task.editorial.copy}</p>}
                {task.editorial?.published_at && <p className="text-[13px] text-[var(--green)]">Publicado em {dateTime(task.editorial.published_at)}</p>}
                {(can.edit('social') && can.manage) && (
                  <div className="flex flex-wrap gap-2">
                    <Button icon={<Pencil size={16} />} onClick={() => setEditing(task)}>Editar</Button>
                    {!task.editorial?.published_at && <Button variant="primary" icon={<CheckCircle2 size={16} />} onClick={() => void publish(task)}>Registrar publicação</Button>}
                  </div>
                )}
              </article>
            </Panel>
          ))}
        </div>
      )}
      {editing !== undefined && (
        <RecordForm key={editing?.id || 'new'} open title={editing ? 'Editar conteúdo' : 'Planejar conteúdo'} onClose={() => setEditing(undefined)}
          initial={editing ? { title: editing.title, client_id: editing.client_id, assigned_to: editing.assigned_to, deadline: editing.deadline, type: editing.editorial?.type, stage: editing.editorial?.stage, scheduled_at: editing.editorial?.scheduled_at?.slice(0, 16), copy: editing.editorial?.copy } : { type: 'Feed', stage: 'Planejamento' }}
          fields={[
            { name: 'title', label: 'Pauta', required: true, full: true },
            { name: 'client_id', label: 'Cliente', type: 'select', options: lookups.clientOptions },
            { name: 'assigned_to', label: 'Responsável', type: 'select', options: lookups.teamOptions },
            { name: 'type', label: 'Formato', type: 'select', required: true, options: FORMATS.map(value => ({ value, label: value })) },
            { name: 'stage', label: 'Etapa', type: 'select', required: true, options: STAGES.map(value => ({ value, label: value })) },
            { name: 'deadline', label: 'Prazo de produção', type: 'date' },
            { name: 'scheduled_at', label: 'Publicação (data e hora)', placeholder: 'AAAA-MM-DDTHH:MM', hint: 'Ex.: 2026-12-15T18:00' },
            { name: 'copy', label: 'Legenda', type: 'textarea' }
          ]}
          onSubmit={async values => {
            const scheduled = String(values.scheduled_at || '');
            if (scheduled && Number.isNaN(Date.parse(scheduled))) throw new Error('Informe a publicação no formato 2026-12-15T18:00.');
            const editorial = { ...editing?.editorial, type: values.type as string, stage: values.stage as string, copy: (values.copy as string) || undefined, scheduled_at: scheduled ? new Date(scheduled).toISOString() : undefined };
            await tasks.save(editing ?? null, { title: values.title as string, client_id: values.client_id as string | null, assigned_to: values.assigned_to as string | null, deadline: values.deadline as string | null, category: 'Social Media', editorial });
          }} />
      )}
    </>
  );
}
