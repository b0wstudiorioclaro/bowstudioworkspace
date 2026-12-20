import { quickClient } from '@/features/clients/quickClient';
import { useAuth } from '@/contexts/AuthContext';
import { Avatar } from '@/components/ui/Layout';
import { isLocalMode } from '@/lib/supabase';
import { uploadLogo } from '@/services/media';
import { mediaFields, projectUrl, readMedia } from './media';
import { useRef, useState, type FormEvent } from 'react';
import { Check, GripVertical, Plus } from 'lucide-react';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { useLookups } from '@/hooks/useLookups';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { PRIORITY, STATUS, WORK_STATUSES, options } from '@/utils/labels';
import { cn } from '@/utils/format';
import { PROJECT_STAGES, syncStages } from '@/features/projects/stages';
import type { Deliverable, Project } from '@/types';

interface Api {
  insert: (row: Partial<Project>) => Promise<Project>;
  update: (id: string, patch: Partial<Project>) => Promise<unknown>;
}

/**
 * Novo projeto ou edição: dados do projeto, escopo (as etapas do processo que este cliente vai ter,
 * marcadas em caixinhas) e observações. As etapas viram a lista de acompanhamento do projeto.
 */
export function ProjectForm({ project, deliverables, categories, api, onClose }: {
  project: Project | null; deliverables: Deliverable[]; categories: string[]; api: Api; onClose: () => void;
}) {
  const { orgId, can } = useCurrentOrg();
  const notify = useToast();
  const lookups = useLookups();
  const { user } = useAuth();
  const [media] = useState(() => readMedia(project));
  const [link, setLink] = useState(media.link);
  const [materials, setMaterials] = useState(media.materials);
  const [photo, setPhoto] = useState(media.photo);
  const [uploading, setUploading] = useState(false);
  const [newName, setNewName] = useState('');
  const [savedId, setSavedId] = useState(project?.id);
  const current = project ? deliverables.filter(item => item.project_id === project.id).sort((a, b) => a.position - b.position).map(item => item.title) : null;
  const [values, setValues] = useState({
    name: project?.name || '', client_id: project?.client_id || '', category: project?.category || '', status: project?.status || 'pendente',
    priority: project?.priority || 'normal', start_date: project?.start_date || '', deadline: project?.deadline || '', description: media.notes
  });
  // Projeto novo: todas as etapas marcadas; desmarque as que este cliente não vai ter.
  const [stages, setStages] = useState<string[]>(current ?? [...PROJECT_STAGES]);
  // Ordem da lista, ajustável por arraste ou pelas setas. Projeto salvo: a ordem gravada, depois as etapas padrão não usadas.
  const [all, setAll] = useState<string[]>(() => {
    const base = current ?? [...PROJECT_STAGES];
    return [...base, ...PROJECT_STAGES.filter(title => !base.includes(title))];
  });
  const [dragging, setDragging] = useState<string | null>(null);
  const [announce, setAnnounce] = useState('');
  const listRef = useRef<HTMLOListElement>(null);
  const [extra, setExtra] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (key: keyof typeof values, value: string) => setValues(state => ({ ...state, [key]: value }));

  const selected = all.filter(title => stages.includes(title));
  const toggle = (title: string) => setStages(list => list.includes(title) ? list.filter(item => item !== title) : [...list, title]);
  const addStage = () => {
    const title = extra.trim();
    if (title && !all.some(item => item.toLowerCase() === title.toLowerCase())) {
      setAll(list => [...list, title]);
      setStages(list => [...list, title]);
    }
    setExtra('');
  };
  const moveStage = (title: string, to: number) => {
    const from = all.indexOf(title);
    if (from < 0 || to < 0 || to >= all.length || to === from) return;
    const next = [...all];
    next.splice(from, 1);
    next.splice(to, 0, title);
    setAll(next);
    setAnnounce(`${title} na posição ${to + 1} de ${next.length}.`);
  };
  // Arraste pela alça (mouse, toque ou caneta): a nova posição é a quantidade de etapas acima do ponteiro.
  const dragTo = (title: string, clientY: number) => {
    const items = Array.from(listRef.current?.children ?? []);
    const from = all.indexOf(title);
    const to = items.reduce((count, element, index) => {
      if (index === from) return count;
      const box = element.getBoundingClientRect();
      return clientY > box.top + box.height / 2 ? count + 1 : count;
    }, 0);
    moveStage(title, to);
  };

  const clientOptions = lookups.clients.filter(client => client.status !== 'encerrado' || client.id === project?.client_id).map(client => ({ value: client.id, label: client.name }));
  if (can.editClients) clientOptions.unshift({ value: 'new', label: '+ Pré-cadastrar cliente' });
  const categoryOptions = [...new Set([...categories, ...(project?.category ? [project.category] : [])])].map(value => ({ value, label: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!values.name.trim()) { setError('Informe o nome do projeto.'); return; }
    if (values.deadline && values.start_date && values.deadline < values.start_date) { setError('A entrega precisa ser igual ou posterior ao início.'); return; }
    if (saving || uploading) return;
    let url: string, materialsUrl: string;
    try { url = projectUrl(link); } catch { setError('Informe um link do projeto válido.'); return; }
    try { materialsUrl = projectUrl(materials); } catch { setError('Informe um link de materiais válido.'); return; }
    setSaving(true);
    try {
      let clientId = values.client_id;
      if (clientId === 'new') {
        if (!can.editClients) throw new Error('Sem permissão para cadastrar clientes.');
        clientId = await quickClient(orgId, newName);
        set('client_id', clientId);
      }
      const row = {
        name: values.name.trim(), client_id: clientId || null, category: values.category || null, status: values.status as Project['status'],
        priority: values.priority as Project['priority'], start_date: values.start_date || null, deadline: values.deadline || null,
        ...mediaFields(isLocalMode, values.description, url, photo, materialsUrl)
      };
      let id = savedId;
      if (id) await api.update(id, row);
      else { id = (await api.insert(row)).id; setSavedId(id); }
      if (id) await syncStages(orgId, id, selected, deliverables);
      notify(project ? 'Projeto atualizado' : 'Projeto cadastrado');
      onClose();
    } catch (failure) { setError((failure as Error).message); }
    finally { setSaving(false); }
  };

  return (
    <Dialog open drawer title={project ? 'Editar projeto' : 'Novo projeto'} onClose={onClose}
      footer={<>{error && <p role="alert" className="mr-auto text-[var(--red)]">{error}</p>}<Button onClick={onClose}>Cancelar</Button><Button variant="primary" type="submit" form="project-form" loading={saving} disabled={uploading}>Salvar</Button></>}>
      <form id="project-form" noValidate onSubmit={submit} className="grid gap-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Nome do projeto" required className="sm:col-span-2" value={values.name} onChange={event => set('name', event.target.value)} />
          <SelectField label="Cliente" placeholder="Sem cliente" options={clientOptions} value={values.client_id} onChange={event => set('client_id', event.target.value)} />
          <SelectField label="Categoria" placeholder="Sem categoria" options={categoryOptions} value={values.category} onChange={event => set('category', event.target.value)} />
          {values.client_id === 'new' && <TextField className="sm:col-span-2" label="Nome do novo cliente" required value={newName} onChange={event => setNewName(event.target.value)} hint="Salvo em Clientes como projeto pontual. Se o nome já existir, usaremos o cadastro ativo." />}
          <TextField className="sm:col-span-2" label="Link do projeto" type="url" value={link} placeholder="https://" onChange={event => setLink(event.target.value)} />
          <TextField className="sm:col-span-2" label="Link de materiais" type="url" value={materials} placeholder="https://" onChange={event => setMaterials(event.target.value)} />
          <div className="flex items-center gap-3 sm:col-span-2">
            <Avatar square size={64} name={values.name || '?'} src={photo || lookups.client(values.client_id)?.logo_url} />
            <div className="grid gap-1">
              <span className="text-sm font-bold">Foto do projeto</span>
              <div className="flex flex-wrap gap-2">
                <label className="btn btn-ghost cursor-pointer focus-within:ring-2">
                  {uploading ? 'Enviando…' : photo ? 'Trocar foto' : 'Enviar foto'}
                  <input type="file" className="sr-only" disabled={saving || uploading} accept="image/jpeg,image/png,image/webp,image/gif" onChange={async event => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (!file || !user) return;
                    setUploading(true);
                    setError('');
                    try { setPhoto(await uploadLogo(file, user.id)); }
                    catch (failure) { setError((failure as Error).message); }
                    finally { setUploading(false); }
                  }} />
                </label>
                {photo && <Button type="button" variant="ghost" onClick={() => setPhoto('')}>Remover foto</Button>}
              </div>
              {!photo && <small>Usa a foto do cliente quando disponível.</small>}
            </div>
          </div>
          <SelectField label="Status" options={WORK_STATUSES.map(value => ({ value, label: STATUS[value].label }))} value={values.status} onChange={event => set('status', event.target.value)} />
          <SelectField label="Prioridade" options={options(PRIORITY)} value={values.priority} onChange={event => set('priority', event.target.value)} />
          <TextField label="Início" type="date" value={values.start_date} onChange={event => set('start_date', event.target.value)} />
          <TextField label="Entrega" type="date" value={values.deadline} onChange={event => set('deadline', event.target.value)} />
        </div>

        <fieldset className="grid gap-3">
          <legend className="mb-1 font-display text-[17px] font-medium">Escopo</legend>
          <p className="-mt-1 text-[13px] text-[var(--muted)] text-pretty">Marque as etapas que este projeto vai ter e arraste pela alça para mudar a sequência. Elas aparecem no projeto para acompanhar o que está pendente, em andamento ou concluído.</p>
          <ol ref={listRef} className="grid gap-2">
            {all.map((title, index) => {
              const on = stages.includes(title);
              return (
                <li key={title} className={cn('flex min-h-12 items-center rounded-xl border transition-colors', on ? 'border-[var(--brand)] bg-[color-mix(in_srgb,var(--brand)_8%,transparent)]' : 'border-[var(--line)] hover:border-[var(--line-strong)]', dragging === title && 'relative z-10 bg-[var(--surface-2)] shadow-lg ring-2 ring-[var(--brand)]')}>
                  <button type="button" aria-label={`Mover ${title}`} aria-describedby="stage-move-hint" title="Arraste para mudar a ordem"
                    className={cn('grid size-11 shrink-0 touch-none place-items-center rounded-l-xl text-[var(--muted)] hover:text-[var(--text)] focus-visible:outline-2 focus-visible:outline-[var(--brand)]', dragging === title ? 'cursor-grabbing' : 'cursor-grab')}
                    onPointerDown={event => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); setDragging(title); }}
                    onPointerMove={event => { if (dragging === title) dragTo(title, event.clientY); }}
                    onPointerUp={() => setDragging(null)} onPointerCancel={() => setDragging(null)}
                    onKeyDown={event => {
                      if (event.key === 'ArrowUp') { event.preventDefault(); moveStage(title, index - 1); }
                      if (event.key === 'ArrowDown') { event.preventDefault(); moveStage(title, index + 1); }
                    }}>
                    <GripVertical size={18} aria-hidden />
                  </button>
                  <label className="flex min-h-12 flex-1 cursor-pointer items-center gap-3 py-2 pr-3">
                    <input type="checkbox" className="size-4 shrink-0 accent-[var(--brand)]" checked={on} onChange={() => toggle(title)} />
                    <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-[var(--surface-2)] text-[12px] font-bold tabular-nums text-[var(--muted)]">{index + 1}</span>
                    <span className="font-medium">{title}</span>
                    {on && <Check size={15} aria-hidden className="ml-auto text-[var(--accent)]" />}
                  </label>
                </li>
              );
            })}
          </ol>
          <p id="stage-move-hint" className="sr-only">Use as setas para cima e para baixo para mudar a posição.</p>
          <p aria-live="polite" className="sr-only">{announce}</p>
          <div className="flex max-w-md gap-2">
            <input className="control" aria-label="Outra etapa" placeholder="Outra etapa (ex.: Sessão de fotos)" maxLength={160} value={extra} onChange={event => setExtra(event.target.value)}
              onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addStage(); } }} />
            <button type="button" className="btn btn-icon" aria-label="Adicionar etapa" title="Adicionar etapa" disabled={!extra.trim()} onClick={addStage}><Plus size={16} /></button>
          </div>
          {project && current && current.some(title => !stages.includes(title)) && (
            <p className="text-[13px] text-[var(--warning)]">Etapas desmarcadas saem do projeto junto com o status delas.</p>
          )}
        </fieldset>

        <TextArea label="Observações" rows={4} value={values.description} onChange={event => set('description', event.target.value)} placeholder="Detalhes combinados, links, restrições…" />
      </form>
    </Dialog>
  );
}
