import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, Pencil, Plus } from 'lucide-react';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { useLookups } from '@/hooks/useLookups';
import { useTasks } from '@/features/tasks/useTasks';
import { RecordForm } from '@/components/RecordForm';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/ui/Feedback';
import { Avatar, PageHeader, Panel, Segmented } from '@/components/ui/Layout';
import { serviceMeta } from '@/features/clients/meta';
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
  // Cliente escolhido fica no endereço (?cliente=ID) para dar para abrir direto ou compartilhar.
  const [params, setParams] = useSearchParams();
  const clientId = params.get('cliente') || '';
  const chooseClient = (id: string) => setParams(current => { const next = new URLSearchParams(current); if (id) next.set('cliente', id); else next.delete('cliente'); return next; }, { replace: true });
  const social = useMemo(() => tasks.rows.filter(task => task.editorial || task.category === 'Social Media'), [tasks.rows]);
  // Clientes do seletor: ativos que contratam social media ou que já têm conteúdo, mais o escolhido.
  const socialClients = useMemo(() => lookups.clients.filter(client => client.id === clientId
    || social.some(task => task.client_id === client.id)
    || (client.status === 'ativo' && (client.services || []).some(item => serviceMeta(item).label === 'Social media'))), [lookups.clients, social, clientId]);
  const ofClient = useMemo(() => social.filter(task => !clientId || task.client_id === clientId), [social, clientId]);
  const stageOf = (task: Task) => task.editorial?.stage || 'Planejamento';
  const count = (value: string) => ofClient.filter(task => value === 'todas' || stageOf(task) === value).length;
  const selected = clientId ? lookups.client(clientId) : null;
  const contents = useMemo(() => ofClient
    .filter(task => stage === 'todas' || (task.editorial?.stage || 'Planejamento') === stage)
    .sort((a, b) => (a.editorial?.scheduled_at || a.deadline || '9999').localeCompare(b.editorial?.scheduled_at || b.deadline || '9999')), [ofClient, stage]);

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
      <div className="mb-4 grid gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className="sr-only" htmlFor="social-cliente">Cliente</label>
          <select id="social-cliente" className="control !w-auto min-w-[min(100%,260px)]" value={clientId} onChange={event => chooseClient(event.target.value)}>
            <option value="">Todos os clientes</option>
            {socialClients.map(client => <option key={client.id} value={client.id}>{client.name}</option>)}
          </select>
          {selected && (
            <span className="flex min-w-0 items-center gap-2.5">
              <Avatar square name={selected.name} src={selected.logo_url} size={36} />
              <span className="min-w-0"><strong className="block truncate font-display text-[17px] font-medium">{selected.name}</strong><small className="text-[12px] text-[var(--muted)]">{count('todas')} {count('todas') === 1 ? 'conteúdo' : 'conteúdos'} · {ofClient.filter(task => task.editorial?.published_at).length} publicado(s)</small></span>
            </span>
          )}
        </div>
        <div className="overflow-x-auto"><Segmented label="Etapa" value={stage} onChange={setStage} options={[{ value: 'todas', label: `Todas (${count('todas')})` }, ...STAGES.map(value => ({ value, label: `${value} (${count(value)})` }))]} /></div>
      </div>
      {tasks.loading ? <Skeleton rows={5} /> : !contents.length ? <Panel><EmptyState title={selected ? `Nenhum conteúdo de ${selected.name} nesta etapa` : 'Nenhum conteúdo nesta etapa'} text="Planeje um conteúdo para começar o calendário editorial." /></Panel> : (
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
          initial={editing ? { title: editing.title, client_id: editing.client_id, assigned_to: editing.assigned_to, deadline: editing.deadline, type: editing.editorial?.type, stage: editing.editorial?.stage, scheduled_at: editing.editorial?.scheduled_at?.slice(0, 16), copy: editing.editorial?.copy } : { type: 'Feed', stage: 'Planejamento', client_id: clientId || null }}
          fields={[
            { name: 'title', label: 'Pauta', required: true, full: true },
            { name: 'client_id', label: 'Cliente', type: 'select', options: lookups.clients.filter(client => client.status === 'ativo' || client.id === editing?.client_id || client.id === clientId).map(client => ({ value: client.id, label: client.name })) },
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
