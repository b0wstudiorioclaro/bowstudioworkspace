import { quickClient } from '@/features/clients/quickClient';
import { useAuth } from '@/contexts/AuthContext';
import { Avatar } from '@/components/ui/Layout';
import { isLocalMode } from '@/lib/supabase';
import { uploadLogo } from '@/services/media';
import { mediaFields, projectUrl, readMedia } from './media';
import { ProjectLinks } from './ProjectLinks';
import { linkMaterialsToClient } from './clientLinks';
import { useRecords } from '@/hooks/useRecords';
import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { useLookups } from '@/hooks/useLookups';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { PRIORITY, STATUS, WORK_STATUSES, options } from '@/utils/labels';
import { StageList } from '@/features/projects/StageList';
import { PROJECT_STAGES, syncStages } from '@/features/projects/stages';
import type { ClientFile, Deliverable, Project, ProjectLink } from '@/types';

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
  const [links, setLinks] = useState<ProjectLink[]>(media.links);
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
  const [extra, setExtra] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (key: keyof typeof values, value: string) => setValues(state => ({ ...state, [key]: value }));
  const linkedClient = values.client_id && values.client_id !== 'new' ? values.client_id : '';
  const clientFiles = useRecords<ClientFile>('client_files', { match: { client_id: linkedClient }, enabled: Boolean(linkedClient) && can.view('clientes') });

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

  const clientOptions = lookups.clients.filter(client => client.status !== 'encerrado' || client.id === project?.client_id).map(client => ({ value: client.id, label: client.name }));
  if (can.editClients) clientOptions.unshift({ value: 'new', label: '+ Pré-cadastrar cliente' });
  const categoryOptions = [...new Set([...categories, ...(project?.category ? [project.category] : [])])].map(value => ({ value, label: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!values.name.trim()) { setError('Informe o nome do projeto.'); return; }
    if (values.deadline && values.start_date && values.deadline < values.start_date) { setError('A entrega precisa ser igual ou posterior ao início.'); return; }
    if (saving || uploading) return;
    let url: string;
    const cleaned: ProjectLink[] = [];
    try { url = projectUrl(link); } catch { setError('Informe um link do projeto válido.'); return; }
    for (const item of links) {
      if (!item.url.trim()) continue;
      try { cleaned.push({ kind: item.kind, label: item.label.trim(), url: projectUrl(item.url) }); }
      catch { setError(`Confira o link ${item.label.trim() ? `“${item.label.trim()}”` : item.url.trim()}: ele não é um endereço válido.`); return; }
    }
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
        ...mediaFields(isLocalMode, values.description, url, photo, cleaned)
      };
      let id = savedId;
      if (id) await api.update(id, row);
      else { id = (await api.insert(row)).id; setSavedId(id); }
      if (id) await syncStages(orgId, id, selected, deliverables);
      notify(project ? 'Projeto atualizado' : 'Projeto cadastrado');
      // Materiais do projeto também ficam nos Arquivos do cliente. O projeto já está salvo se isto falhar.
      if (can.editClients && clientId) {
        try {
          const added = await linkMaterialsToClient(orgId, clientId, row.name, cleaned);
          if (added) notify(added > 1 ? `${added} links de materiais salvos no cliente` : 'Link de materiais salvo no cliente');
        } catch (failure) { notify(`Projeto salvo, mas os materiais não foram para o cliente: ${(failure as Error).message}`, { error: true }); }
      }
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
          <ProjectLinks links={links} onChange={setLinks} clientFiles={clientFiles.rows} />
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
          <p className="-mt-1 text-[13px] text-[var(--muted)] text-pretty">Marque as etapas que este projeto vai ter e segure um bloco para arrastar e mudar a sequência. Elas aparecem no projeto para acompanhar o que está pendente, em andamento ou concluído.</p>
          <StageList stages={all} selected={stages} onToggle={toggle} onReorder={setAll} />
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
