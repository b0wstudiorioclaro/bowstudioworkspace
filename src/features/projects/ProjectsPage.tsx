import { LINK_KINDS, linkSource, readMedia } from './media';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ExternalLink, CheckCircle2, ChevronDown, Circle, CircleDot, Eye, FilterX, FolderOpen, Globe, ListChecks, Pencil, Plus, Trash2 } from 'lucide-react';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { useLookups } from '@/hooks/useLookups';
import { useRecords } from '@/hooks/useRecords';
import { useConfirm } from '@/components/ui/Confirm';
import { Button } from '@/components/ui/Button';
import { SelectField, TextField } from '@/components/ui/Field';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/ui/Feedback';
import { Avatar, PageHeader, Panel } from '@/components/ui/Layout';
import { Badge, StatusBadge } from '@/components/ui/StatusBadge';
import { projectHealth, projectProgress, type Health } from '@/utils/domain';
import { cn, date } from '@/utils/format';
import { useTags } from '@/features/tags/useTags';
import { categoryTone, PROJECT_CATEGORIES, projectTypeKey, projectTypeOptions } from '@/features/projects/categories';
import { OrganizeCategories } from '@/features/projects/OrganizeCategories';
import { ProjectForm } from '@/features/projects/ProjectForm';
import type { Deliverable, Project, Task, WorkStatus } from '@/types';

const HEALTH: Record<Health, { label: string; tone: string }> = { no_prazo: { label: 'No prazo', tone: 'green' }, em_risco: { label: 'Em risco', tone: 'amber' }, atrasado: { label: 'Atrasado', tone: 'red' }, concluido: { label: 'Concluído', tone: 'neutral' } };
/** Encerrado: concluído, cancelado ou arquivado. O resto está em andamento. */
const closed = (project: Project) => project.status === 'concluido' || project.status === 'cancelado' || Boolean(project.archived_at);
/** Andamento de cada etapa do escopo: cor sempre com ícone e texto. */
const STAGE_STATES: Array<{ value: WorkStatus; label: string; short: string; tone: string; icon: typeof Circle }> = [
  { value: 'pendente', label: 'Pendente', short: 'Pendente', tone: 'amber', icon: Circle },
  { value: 'em_andamento', label: 'Em andamento', short: 'Andamento', tone: 'blue', icon: CircleDot },
  { value: 'concluido', label: 'Concluído', short: 'Concluído', tone: 'green', icon: CheckCircle2 }
];

/** Projetos ativos e encerrados; cada um abre para acompanhar as etapas do escopo. */
export default function ProjectsPage() {
  const { can } = useCurrentOrg();
  const notify = useToast();
  const confirm = useConfirm();
  const lookups = useLookups();
  const { forScope } = useTags();
  const projects = useRecords<Project>('projects', { order: { column: 'deadline', ascending: true } });
  const deliverables = useRecords<Deliverable>('project_deliverables', { order: { column: 'position', ascending: true }, limit: 5000 });
  const tasks = useRecords<Task>('tasks', { select: 'id, project_id, status, archived_at, organization_id, created_at' });
  // Vindo de um contrato: mostra só o projeto dele, já aberto, até a pessoa pedir todos.
  const [params, setParams] = useSearchParams();
  const focused = params.get('projeto');
  const [query, setQuery] = useState('');
  const [selectedType, setSelectedType] = useState('');
  const [open, setOpen] = useState<string[]>(focused ? [focused] : []);
  const [editing, setEditing] = useState<Project | null | undefined>(undefined);

  const tags = forScope('projetos');
  const categories = [...PROJECT_CATEGORIES, ...tags.map(tag => tag.name).filter(name => !PROJECT_CATEGORIES.includes(name))];
  const types = projectTypeOptions([...categories, ...projects.rows.map(row => row.category)]);
  const type = types.some(option => option.value === selectedType) ? selectedType : '';
  const hasFilters = Boolean(query.trim() || type || focused);
  const tone = (category: string) => tags.find(tag => tag.name === category)?.tone || categoryTone(category) || 'neutral';
  const stagesOf = (id: string) => deliverables.rows.filter(item => item.project_id === id).sort((a, b) => a.position - b.position);

  const filtered = useMemo(() => {
    const text = query.trim().toLowerCase();
    return projects.rows.filter(row => {
      if (focused && row.id !== focused) return false;
      if (type && projectTypeKey(row.category) !== type) return false;
      return !text || `${row.name} ${lookups.clientName(row.client_id)} ${row.category || ''}`.toLowerCase().includes(text);
    });
  }, [projects.rows, query, type, focused, lookups]);
  const groups = [
    { key: 'ativos', title: 'Projetos ativos', rows: filtered.filter(row => !closed(row)), empty: 'Nenhum projeto em andamento' },
    { key: 'encerrados', title: 'Projetos encerrados', rows: filtered.filter(closed), empty: 'Nenhum projeto encerrado' }
  ];

  const toggle = (id: string) => setOpen(list => list.includes(id) ? list.filter(item => item !== id) : [...list, id]);

  const setStage = async (project: Project, stage: Deliverable, status: WorkStatus) => {
    if (stage.status === status) return;
    try {
      await deliverables.update(stage.id, { status });
      // Primeira etapa que sai de pendente coloca o projeto em andamento.
      if (status !== 'pendente' && project.status === 'pendente') await projects.update(project.id, { status: 'em_andamento' });
    } catch (failure) { notify((failure as Error).message, { error: true }); }
  };

  const finish = async (project: Project) => {
    const previous = project.status;
    try {
      await projects.update(project.id, { status: 'concluido' });
      notify(`${project.name} concluído e movido para encerrados`, { undo: async () => { await projects.update(project.id, { status: previous }); } });
    } catch (failure) { notify((failure as Error).message, { error: true }); }
  };

  const destroy = async (project: Project) => {
    if (!await confirm({ title: 'Excluir projeto?', message: `“${project.name}” e as etapas dele serão excluídos. As demandas e os lançamentos continuam no sistema, sem o vínculo com o projeto.` })) return;
    const stages = stagesOf(project.id);
    try {
      await projects.remove(project.id);
      const snapshot = Object.fromEntries(Object.entries(project).filter(([, value]) => typeof value !== 'object' || value === null || Array.isArray(value)));
      notify(`${project.name} excluído`, { undo: async () => {
        try {
          await projects.insert(snapshot as Partial<Project>);
          for (const stage of stages) await deliverables.insert({ id: stage.id, project_id: stage.project_id, title: stage.title, status: stage.status, due_date: stage.due_date, position: stage.position });
          notify('Exclusão desfeita');
        } catch (failure) { notify((failure as Error).message, { error: true }); }
      } });
    } catch (failure) { notify((failure as Error).message, { error: true }); }
  };

  const loading = projects.loading || deliverables.loading;

  return (
    <>
      <PageHeader title="Projetos" description="Cada projeto abre para mostrar as etapas do escopo; o progresso conta as etapas concluídas."
        actions={<><OrganizeCategories />{can.manage && <Button variant="primary" icon={<Plus size={17} />} onClick={() => setEditing(null)}>Novo projeto</Button>}</>} />
      {(projects.error || deliverables.error) && <div className="mb-4"><ErrorBanner message={projects.error || deliverables.error} onRetry={() => { void projects.reload(); void deliverables.reload(); }} /></div>}
      <div className="grid gap-4">
        <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,24rem)_minmax(0,16rem)_auto] sm:justify-start">
          <TextField label="Buscar projeto" type="search" placeholder="Nome do projeto ou cliente" value={query} onChange={event => setQuery(event.target.value)} />
          <SelectField label="Tipo de projeto" placeholder="Todos os tipos" options={types} value={type} onChange={event => setSelectedType(event.target.value)} />
          <Button variant="ghost" icon={<FilterX size={16} />} disabled={!hasFilters} onClick={() => { setQuery(''); setSelectedType(''); if (focused) setParams({}); }}>Limpar filtros</Button>
        </div>
        {groups.map(group => (
          <Panel key={group.key} title={group.title} actions={!loading && <span className="text-[13px] text-[var(--muted)] tabular-nums">{group.rows.length} {group.rows.length === 1 ? 'projeto' : 'projetos'}</span>}>
            {loading ? <Skeleton rows={3} /> : !group.rows.length ? <EmptyState title={hasFilters ? 'Nada encontrado' : group.empty} text={hasFilters ? 'Ajuste a busca ou o tipo de projeto.' : undefined} /> : (
              <ul className="grid gap-2">
                {group.rows.map(project => {
                  const stages = stagesOf(project.id);
                  const progress = projectProgress(project, tasks.rows, deliverables.rows);
                  const health = HEALTH[projectHealth(project, progress.percent)];
                  const expanded = open.includes(project.id);
                  const media = readMedia(project);
                  const panelId = `etapas-${project.id}`;
                  const category = project.category?.trim();
                  return (
                    <li key={project.id} className={cn('rounded-2xl border bg-[var(--surface-1)] transition-colors', expanded ? 'border-[var(--line-strong)]' : 'border-[var(--outline)] hover:border-[var(--line-strong)]')}>
                      <div className="project-row flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:p-4">
                        <button type="button" aria-expanded={expanded} aria-controls={panelId} onClick={() => toggle(project.id)}
                          className="project-summary grid min-w-0 flex-1 items-center gap-x-5 gap-y-2.5 rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--brand)]">
                          <span className="flex min-w-0 items-center gap-2.5">
                            <ChevronDown size={18} aria-hidden className={cn('shrink-0 text-[var(--muted)] transition-transform duration-200 motion-reduce:transition-none', !expanded && '-rotate-90')} />
                            <Avatar square size={46} name={project.name} src={media.photo || lookups.client(project.client_id)?.logo_url} />
                            <span className="grid min-w-0 gap-1 [overflow-wrap:anywhere]">
                              <strong className="text-[15px]">{project.name}</strong>
                              <span className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-[var(--muted)]">
                                {project.client_id && lookups.clientName(project.client_id)}
                                <span className={`badge tone-${category ? tone(category) : 'neutral'} max-w-full !text-[11.5px] whitespace-normal`}>{category || 'Sem categoria'}</span>
                              </span>
                            </span>
                          </span>
                          <span className="flex flex-wrap items-center gap-2"><StatusBadge status={project.status} />{project.status !== 'concluido' && <Badge tone={health.tone}>{health.label}</Badge>}</span>
                          <span className="grid gap-1">
                            <span className="flex items-center gap-2">
                              <span className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--surface-2)]" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent} aria-label={`Progresso de ${project.name}`}>
                                <span className={cn('block h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none', progress.percent === 100 ? 'bg-[var(--green)]' : 'bg-[var(--brand)]')} style={{ width: `${progress.percent}%` }} />
                              </span>
                              <b className="w-10 text-right text-[13px] tabular-nums">{progress.percent}%</b>
                            </span>
                            <small className="text-[12px] text-[var(--muted)] tabular-nums">{stages.length ? `${progress.done} de ${progress.total} etapas concluídas` : progress.total ? `${progress.done} de ${progress.total} demandas concluídas` : 'Sem etapas no escopo'}</small>
                          </span>
                          <span className="text-[13px] whitespace-nowrap text-[var(--muted)]">Entrega <b className="text-[var(--ink)]">{date(project.deadline)}</b></span>
                        </button>
                        <div className="flex shrink-0 items-center justify-end gap-1">
                        {media.link && <a href={media.link} target="_blank" rel="noopener noreferrer" className="btn btn-ghost" aria-label={`Abrir projeto ${project.name}`}><ExternalLink size={16} aria-hidden /><span className="hidden xl:inline">Abrir</span></a>}
                        {can.manage && (
                          <span className="flex shrink-0 gap-1">
                            <Button variant="ghost" iconOnly label={`Editar ${project.name}`} icon={<Pencil size={16} />} onClick={() => setEditing(project)} />
                            <Button variant="ghost" iconOnly label={`Excluir ${project.name}`} icon={<Trash2 size={16} />} onClick={() => void destroy(project)} />
                          </span>
                        )}
                        </div>
                      </div>

                      <div id={panelId} hidden={!expanded} className="border-t border-[var(--line)] px-3 pt-3 pb-4 sm:px-4">
                        {(media.link || media.links.length > 0) && (
                          <ul className="mb-3 grid gap-2 sm:grid-cols-2" aria-label={`Links de ${project.name}`}>
                            {[...(media.link ? [{ kind: 'projeto' as const, label: '', url: media.link }] : []), ...media.links].map(item => {
                              const Icon = item.kind === 'projeto' ? Globe : item.kind === 'materiais' ? FolderOpen : Eye;
                              const kind = item.kind === 'projeto' ? 'Link do projeto' : LINK_KINDS[item.kind].label;
                              return (
                                <li key={item.kind + item.url} className="min-w-0">
                                  <a href={item.url} target="_blank" rel="noopener noreferrer" aria-label={`${kind}: ${item.label || linkSource(item.url)}`} title={`Abrir ${item.label || kind} em nova aba`}
                                    className={cn('flex min-h-12 items-center gap-3 rounded-xl border px-3 py-2 font-bold no-underline transition-colors', item.kind === 'materiais' ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] hover:border-[var(--accent)]' : item.kind === 'projeto' ? 'border-[color-mix(in_srgb,var(--green)_40%,transparent)] bg-[color-mix(in_srgb,var(--green)_8%,transparent)] text-[var(--green)] hover:border-[var(--green)]' : 'border-[var(--line-strong)] bg-[var(--surface-2)] text-[var(--ink)] hover:border-[var(--muted)]')}>
                                    <Icon size={18} aria-hidden className="mx-1 shrink-0" />
                                    <span className="grid min-w-0">
                                      <span className="truncate">{item.label || kind}</span>
                                      <small className="truncate text-[12px] font-medium text-[var(--muted)]">{kind} · {linkSource(item.url)}</small>
                                    </span>
                                    <ExternalLink size={16} aria-hidden className="ml-auto shrink-0" />
                                  </a>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                        {stages.length ? (
                          <ol className="grid gap-2" aria-label={`Etapas de ${project.name}`}>
                            {stages.map((stage, index) => {
                              const state = STAGE_STATES.find(item => item.value === stage.status) || STAGE_STATES[0];
                              return (
                                <li key={stage.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-[var(--surface-2)] px-3 py-2.5">
                                  <span aria-hidden className={`badge tone-${state.tone} !grid size-7 shrink-0 place-items-center !rounded-full !p-0`}>{stage.status === 'concluido' ? <CheckCircle2 size={15} /> : <b className="text-[12px] tabular-nums">{index + 1}</b>}</span>
                                  <span className={cn('min-w-0 flex-1 font-medium', stage.status === 'concluido' && 'text-[var(--muted)] line-through decoration-[var(--muted)]')}>{stage.title}</span>
                                  {can.manage ? (
                                    <span role="group" aria-label={`Andamento de ${stage.title}`} className="grid w-full grid-cols-3 gap-1 sm:flex sm:w-auto">
                                      {STAGE_STATES.map(option => (
                                        <button key={option.value} type="button" aria-label={option.label} aria-pressed={stage.status === option.value} onClick={() => void setStage(project, stage, option.value)}
                                          className={cn(`badge tone-${option.tone} !min-h-9 justify-center !px-2 !text-[12px] whitespace-nowrap transition-[opacity,box-shadow] sm:!min-h-8 sm:!px-2.5`, stage.status === option.value ? 'shadow-[inset_0_0_0_1.5px_var(--tone-fg)]' : 'opacity-55 grayscale-[.5] hover:opacity-100 hover:grayscale-0')}>
                                          <option.icon size={13} aria-hidden className="hidden shrink-0 sm:block" /><span className="sm:hidden">{option.short}</span><span className="hidden sm:inline">{option.label}</span>
                                        </button>
                                      ))}
                                    </span>
                                  ) : <Badge tone={state.tone}><state.icon size={13} aria-hidden />{state.label}</Badge>}
                                </li>
                              );
                            })}
                          </ol>
                        ) : (
                          <div className="flex flex-wrap items-center gap-3 text-[14px] text-[var(--muted)]">
                            <ListChecks size={18} aria-hidden />Nenhuma etapa no escopo deste projeto.
                            {can.manage && <Button onClick={() => setEditing(project)}>Definir escopo</Button>}
                          </div>
                        )}
                        {can.manage && stages.length > 0 && progress.percent === 100 && !closed(project) && (
                          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-[color-mix(in_srgb,var(--green)_40%,transparent)] bg-[color-mix(in_srgb,var(--green)_8%,transparent)] px-3 py-2.5 text-[14px]">
                            <CheckCircle2 size={18} className="text-[var(--green)]" aria-hidden />Todas as etapas concluídas.
                            <Button variant="primary" className="ml-auto" onClick={() => void finish(project)}>Concluir projeto</Button>
                          </div>
                        )}
                        {media.notes && (
                          <div className="mt-4 grid gap-1">
                            <h3 className="text-[13px] font-bold text-[var(--muted)]">Observações</h3>
                            <p className="text-[14px] leading-relaxed whitespace-pre-line text-pretty">{media.notes}</p>
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        ))}
      </div>
      {editing !== undefined && (
        <ProjectForm key={editing?.id || 'new'} project={editing} deliverables={deliverables.rows} categories={categories} api={projects}
          onClose={() => setEditing(undefined)} />
      )}
    </>
  );
}
