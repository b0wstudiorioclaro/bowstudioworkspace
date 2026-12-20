import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowUpRight, FolderKanban, Network, Plus } from 'lucide-react';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/ui/Feedback';
import { SelectField, TextField } from '@/components/ui/Field';
import { PageHeader, Panel } from '@/components/ui/Layout';
import { useRecords } from '@/hooks/useRecords';
import { friendlyError } from '@/lib/supabase';
import { dateTime } from '@/utils/format';
import type { MindMap, MindNode, Project } from '@/types';
import { layoutTree } from './layout';
import { Preview } from './MapCanvas';
import { MapEditor } from './MapEditor';

function MapForm({ map, projects, close, save }: {
  map?: MindMap; projects: Project[]; close: () => void; save: (title: string, project_id: string | null) => Promise<void>;
}) {
  const [title, setTitle] = useState(map?.title || '');
  const [project, setProject] = useState(map?.project_id || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError('Dê um nome ao mapa.');
    setBusy(true);
    try { await save(title.trim(), project || null); close(); }
    catch (reason) { setError(friendlyError(reason)); }
    finally { setBusy(false); }
  };
  return <Dialog open title={map ? 'Editar mapa' : 'Novo mapa'} onClose={close} footer={<>
    <Button onClick={close}>Cancelar</Button><Button variant="primary" type="submit" form="map-form" loading={busy}>{map ? 'Salvar' : 'Criar mapa'}</Button></>}>
    <form className="grid gap-4" onSubmit={submit} id="map-form">
      <TextField autoFocus label="Nome do mapa *" placeholder="Ex. Lançamento da marca" required maxLength={120} value={title} onChange={e => setTitle(e.target.value)}
        hint={map ? undefined : 'Você poderá editar o tópico central separadamente.'} />
      <SelectField label="Projeto" value={project} placeholder="Sem projeto" onChange={e => setProject(e.target.value)}
        options={projects.filter(p => !p.archived_at || p.id === project).map(p => ({ label: p.name, value: p.id }))}
        hint="As novas demandas do mapa já virão com o projeto e o cliente selecionados." />
      {error && <ErrorBanner message={error} />}
    </form>
  </Dialog>;
}

function MapsWorkspace({ id }: { id?: string }) {
  const navigate = useNavigate();
  const { can } = useCurrentOrg();
  const maps = useRecords<MindMap>('mind_maps', { match: id ? { id } : undefined, order: { column: 'updated_at' } });
  const nodes = useRecords<MindNode>('mind_nodes', { match: id ? { map_id: id } : undefined, order: { column: 'created_at', ascending: true }, limit: 20000 });
  const projects = useRecords<Project>('projects', { includeArchived: true, order: { column: 'name', ascending: true } });
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<MindMap | null>();
  const project = (map: MindMap) => projects.rows.find(row => row.id === map.project_id);
  const filtered = maps.rows.filter(map => (map.title + ' ' + (project(map)?.name || '')).toLowerCase().includes(query.trim().toLowerCase()));
  const save = async (title: string, project_id: string | null) => {
    if (editing) await maps.update(editing.id, { title, project_id }, editing.updated_at);
    else {
      const created = await maps.insert({ title, project_id });
      navigate('/mapa-mental/' + created.id);
    }
  };

  const byMap = new Map<string, MindNode[]>();
  for (const node of nodes.rows) {
    if (!byMap.has(node.map_id)) byMap.set(node.map_id, []);
    byMap.get(node.map_id)!.push(node);
  }
  const error = maps.error || nodes.error;
  if (error) return <ErrorBanner message={error} onRetry={() => { void maps.reload(); void nodes.reload(); }} />;
  if (maps.loading || nodes.loading) return <Skeleton />;
  const current = maps.rows[0];
  if (id && (!current || !nodes.rows.length)) return <EmptyState icon={Network} title="Mapa indisponível"
    action={<Link className="btn" to="/mapa-mental">Meus mapas</Link>} />;
  return <>
    {id ? <MapEditor map={current} project={project(current)} nodes={nodes}
      editMap={() => setEditing(current)} deleteMap={async () => { await maps.remove(id); navigate('/mapa-mental', { replace: true }); }} />
      : <>
        <PageHeader title="Mapa mental" description="Organize o escopo do projeto e transforme os tópicos em demandas."
          actions={can.manage && <Button variant="primary" icon={<Plus size={18} />} onClick={() => setEditing(null)}>Novo mapa</Button>} />
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <h2 className="flex min-h-10 items-center gap-3">Meus mapas <span className="badge tone-neutral">{maps.rows.length}</span></h2>
          <TextField className="w-full sm:w-64" label="Buscar mapas" type="search" placeholder="Nome ou projeto" value={query} onChange={e => setQuery(e.target.value)} />
        </div>
        {!filtered.length ? <Panel className="mind-dots"><EmptyState icon={Network} title={query ? 'Nenhum mapa encontrado' : 'Seu primeiro mapa começa com um tópico'}
          text={query ? 'Tente outro nome ou projeto.' : 'Crie o mapa, use “Filho” para abrir um ramo, escreva direto no bloco e arraste para onde quiser.'} /></Panel>
          : <div className="studio-cards">
            {filtered.map(map => {
              const topics = byMap.get(map.id) || [];
              return <Link className="panel studio-card animate-rise overflow-hidden !p-0" key={map.id} to={'/mapa-mental/' + map.id}>
                <Preview tree={layoutTree(topics)} />
                <div className="grid gap-2 border-t border-line p-5">
                  <div className="flex items-start justify-between gap-2"><h2>{map.title}</h2><ArrowUpRight size={20} className="shrink-0 text-accent" /></div>
                  {project(map) && <p className="flex items-center gap-2 text-muted"><FolderKanban size={15} />{project(map)?.name}</p>}
                  <p className="text-[13px] text-subtle">{topics.length} {topics.length === 1 ? 'tópico' : 'tópicos'} · {dateTime(map.updated_at)}</p>
                </div>
              </Link>;
            })}
          </div>}
      </>}
    {can.manage && editing !== undefined && <MapForm map={editing ?? undefined} projects={projects.rows} save={save} close={() => setEditing(undefined)} />}
  </>;
}

export default function MapsPage() {
  const { orgId } = useCurrentOrg();
  const { id } = useParams();
  return <MapsWorkspace key={orgId + id} id={id} />;
}
