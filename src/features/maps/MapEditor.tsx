import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, Download, FileText, Image, ListChecks, Pencil, Plus, Presentation as PresentationIcon, StickyNote, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/Confirm';
import { Dialog } from '@/components/ui/Dialog';
import { ErrorBanner } from '@/components/ui/Feedback';
import { TextArea, TextField } from '@/components/ui/Field';
import { PageHeader } from '@/components/ui/Layout';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { TaskForm } from '@/features/tasks/TaskForm';
import { useTasks } from '@/features/tasks/useTasks';
import type { useRecords } from '@/hooks/useRecords';
import { friendlyError } from '@/lib/supabase';
import { displayStatus } from '@/utils/domain';
import type { MindMap, MindNode, NodeColor, Project, Task } from '@/types';
import { center, freeSpot, layoutTree, nodeColor, offsetFrom, tones, type Offset, type Side } from './layout';
import { exportMap } from './export';
import { MapCanvas, Presentation } from './MapCanvas';

/** Tópico novo enquanto o nome é escrito no bloco. Só vai para o banco quando tiver nome. */
const DRAFT = 'novo-topico';
interface Writing { id: string; parent?: string; side?: Side; from: string; title: string; busy: boolean }

function TopicForm({ node, close, save }: { node: MindNode; close: () => void; save: (title: string, note: string) => Promise<void> }) {
  const [title, setTitle] = useState(node.title);
  const [note, setNote] = useState(node.note);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return setError('Dê um nome ao tópico.');
    setBusy(true);
    try { await save(title.trim(), note.trim()); close(); }
    catch (reason) { setError(friendlyError(reason)); }
    finally { setBusy(false); }
  };
  return <Dialog open title="Editar tópico" onClose={close}
    footer={<><Button onClick={close}>Cancelar</Button><Button type="submit" form="topic-form" variant="primary" loading={busy}>Salvar</Button></>}>
    <form id="topic-form" className="grid gap-4" onSubmit={submit}>
      <TextField label="Tópico *" value={title} onChange={e => setTitle(e.target.value)} maxLength={120} required autoFocus />
      <TextArea label="Anotações" rows={5} value={note} onChange={e => setNote(e.target.value)} maxLength={10000} />
      {error && <ErrorBanner message={error} />}
    </form>
  </Dialog>;
}

interface Props {
  map: MindMap; project?: Project; nodes: ReturnType<typeof useRecords<MindNode>>;
  editMap: () => void; deleteMap: () => Promise<void>;
}
export function MapEditor({ map, project, nodes, editMap, deleteMap }: Props) {
  const notify = useToast();
  const confirm = useConfirm();
  const { can } = useCurrentOrg();
  const tasks = useTasks(true);
  const [selection, choose] = useState(map.id);
  const [hidden, setHidden] = useState(new Set<string>());
  const [edit, setEdit] = useState<MindNode>();
  const [taskForm, setTaskForm] = useState<{ node: MindNode; task?: Task }>();
  const [show, setShow] = useState(false);
  const [download, setDownload] = useState(false);
  const [writing, setWriting] = useState<Writing>();
  const [placed, setPlaced] = useState<Record<string, Offset>>({});
  const timers = useRef(new Map<string, number>());
  const saving = useRef<Promise<string | undefined> | null>(null);
  const [colorBusy, setColorBusy] = useState(false);
  // O que está sendo movido ou escrito aparece na hora; o banco confirma em seguida.
  const rows = nodes.rows.map((row): MindNode => ({ ...row, ...placed[row.id], ...(writing?.id === row.id ? { title: writing.title } : {}) }));
  let spot: Offset | null = null;
  if (writing?.parent) {
    const draft: MindNode = { id: DRAFT, organization_id: map.organization_id, created_at: '', map_id: map.id, parent_id: writing.parent, title: writing.title, note: '', color: 'neutral' };
    spot = freeSpot(rows, draft, hidden, writing.side);
    rows.push({ ...draft, ...spot });
  }
  const full = layoutTree(rows);
  const visible = hidden.size ? layoutTree(rows, hidden) : full;
  const selected = visible.items.find(item => item.node.id === selection) || visible.items[0];
  if (!selected) return <ErrorBanner message="O tópico central está indisponível." onRetry={nodes.reload} />;
  const active = selected.node;
  const linked = new Set(tasks.rows.flatMap(t => t.mind_node_id ? [t.mind_node_id] : []));
  const task = tasks.rows.find(t => t.mind_node_id === active.id);
  const drafting = active.id === DRAFT;
  const save = async (title: string, note: string) => {
    if (!edit) return;
    // Mover ou recolorir o bloco com o formulário aberto não conta como conflito de texto.
    const current = nodes.rows.find(row => row.id === edit.id);
    const same = current?.title === edit.title && current.note === edit.note;
    await nodes.update(edit.id, { title, note }, same ? current.updated_at : edit.updated_at);
    choose(edit.id);
  };
  const report = (reason: unknown) => notify(friendlyError(reason), { error: true });
  const toggle = (id: string) => {
    const next = new Set(hidden);
    if (next.has(id)) next.delete(id); else next.add(id);
    setHidden(next); choose(id);
  };
  const open = (id: string) => setHidden(current => { const next = new Set(current); next.delete(id); return next; });
  const write = (node: MindNode) => { if (node.id === DRAFT) return; choose(node.id); setWriting({ id: node.id, from: node.title, title: node.title, busy: false }); };
  // O bloco novo já nasce na mesa, pronto para escrever. Se o pai ainda está sendo salvo, espera o registro dele.
  const add = async (node: MindNode, side?: Side) => {
    const saved = await saving.current;
    const parent = node.id === DRAFT ? saved : node.id;
    if (!parent) return;
    open(parent); choose(DRAFT);
    setWriting({ id: DRAFT, parent, side, from: '', title: '', busy: false });
  };
  const finish = (keep: boolean) => {
    if (!writing || saving.current) return;
    const { parent, from } = writing;
    const title = writing.title.trim().replace(/\s+/g, ' ');
    if (!keep || !title || title === from) {
      setWriting(undefined);
      if (parent) choose(parent);
      return;
    }
    const store = async () => {
      if (parent) {
        setWriting({ ...writing, title, busy: true });
        const row = await nodes.insert({ map_id: map.id, parent_id: parent, title, note: '', color: 'neutral', ...spot });
        choose(row.id); setWriting(undefined);
        return row.id;
      }
      setWriting(undefined);
      const current = nodes.rows.find(row => row.id === writing.id);
      if (current?.title !== from) throw new Error('O nome deste tópico mudou em outra tela. Confira a versão atual.');
      await nodes.update(writing.id, { title });
      return writing.id;
    };
    saving.current = store().catch(reason => {
      report(reason);
      if (parent) setWriting({ ...writing, busy: false });
      return undefined;
    }).finally(() => { saving.current = null; });
  };
  const moveTopic = (id: string, dx: number, dy: number, wait = 0) => {
    const item = visible.items.find(row => row.node.id === id);
    if (!item) return;
    const parent = visible.items.find(row => row.node.id === item.node.parent_id);
    const middle = center(item);
    const offset = offsetFrom(parent, { x: middle.x + dx, y: middle.y + dy });
    setPlaced(current => ({ ...current, [id]: offset }));
    window.clearTimeout(timers.current.get(id));
    timers.current.set(id, window.setTimeout(async () => {
      timers.current.delete(id);
      try { await nodes.update(id, offset); await nodes.reload(); }
      catch (reason) { report(reason); }
      finally {
        setPlaced(current => {
          if (current[id] !== offset) return current;
          const next = { ...current };
          delete next[id];
          return next;
        });
      }
    }, wait));
  };
  const recolor = async (color: NodeColor) => {
    if (color === active.color || drafting) return;
    setColorBusy(true);
    try { await nodes.update(active.id, { color }); }
    catch (reason) { report(reason); }
    finally { setColorBusy(false); }
  };
  const remove = async (whole: boolean) => {
    const name = whole ? map.title : active.title;
    if (!await confirm({ title: whole ? 'Excluir mapa?' : 'Excluir tópico?', message:
      '“' + name + '” e todos os seus subtópicos serão excluídos. As demandas criadas continuarão no workspace.' })) return;
    try {
      if (whole) await deleteMap();
      else if (active.parent_id) {
        await nodes.remove(active.id);
        choose(active.parent_id);
        await nodes.reload();
      }
      notify(whole ? 'Mapa excluído' : 'Tópico excluído');
    } catch (reason) { report(reason); }
  };
  const exportFile = async (format: 'png' | 'txt') => {
    try { await exportMap(map.title, full, format); setDownload(false); }
    catch (reason) { report(reason); }
  };
  return <div className="mind-editor">
    <Link to="/mapa-mental" className="mb-2 inline-flex min-h-10 items-center gap-2 font-bold"><ArrowLeft size={16} />Meus mapas</Link>
    <PageHeader title={map.title} description={[project?.name, full.items.length === 1 ? '1 tópico' : full.items.length + ' tópicos'].filter(Boolean).join(' · ')}
      actions={<>
        <Button icon={<PresentationIcon size={16} />} onClick={() => setShow(true)}>Modo aula</Button>
        <Button icon={<Download size={16} />} onClick={() => setDownload(true)}>Exportar</Button>
        {can.manage && <>
          <Button variant="ghost" iconOnly label="Editar mapa" icon={<Pencil size={17} />} onClick={editMap} />
          <Button variant="ghost" iconOnly label="Excluir mapa" icon={<Trash2 size={17} />} onClick={() => void remove(true)} />
        </>}
      </>} />
    <section className="mind-board" aria-label="Editor do mapa">
      <MapCanvas tree={visible} active={active.id} choose={choose} hidden={hidden} toggle={toggle} linked={linked}
        edit={can.manage ? write : undefined} add={can.manage ? (node, side) => void add(node, side) : undefined} move={can.manage ? moveTopic : undefined}
        typing={writing} onType={title => setWriting(current => current && { ...current, title })} onTyped={finish} />
      {can.manage && <div className="mind-toolbar" role="group" aria-label="Ações do tópico selecionado">
        <Button variant="primary" icon={<Plus size={17} />} onClick={() => void add(active)}>Filho</Button>
        <Button variant="ghost" icon={<Pencil size={16} />} disabled={drafting} onClick={() => setEdit(active)}>Editar tópico</Button>
        <div className="mind-colors" role="group" aria-label="Cor do tópico">{(Object.keys(tones) as NodeColor[]).map(color =>
          <button type="button" key={color} disabled={colorBusy || drafting} aria-pressed={color === active.color} aria-label={tones[color]} title={tones[color]}
            onClick={() => void recolor(color)}><span style={{ background: nodeColor(color) }}>{color === active.color && <Check size={15} strokeWidth={3} />}</span></button>)}</div>
        <Button icon={<ListChecks size={17} />} disabled={drafting || tasks.loading || !!tasks.error} onClick={() => setTaskForm({ node: active, task })}>
          {task ? 'Ver demanda' : 'Virar demanda'}</Button>
        {active.parent_id && !drafting && <Button variant="ghost" iconOnly label="Excluir tópico" icon={<Trash2 size={16} />} onClick={() => void remove(false)} />}
      </div>}
    </section>
    {tasks.error && <ErrorBanner message={tasks.error} onRetry={tasks.reload} />}
    <div className="mt-4 flex flex-wrap items-start gap-3 px-1">
      <StickyNote size={18} className="mt-1 text-accent" />
      <div className="min-w-0 flex-[1_1_240px] [overflow-wrap:anywhere]" aria-live="polite">
        <strong>{active.title || 'Novo tópico'}</strong>
        <p className="mt-1 whitespace-pre-wrap text-muted">{active.note || (can.manage ? 'Use “Editar tópico” para adicionar anotações.' : 'Sem anotações.')}</p>
      </div>
      {task && <div className="flex max-w-full flex-wrap items-center gap-2 [overflow-wrap:anywhere]"><ListChecks size={18} />{task.title}<StatusBadge status={displayStatus(task)} /></div>}
    </div>
    {edit && can.manage && <TopicForm node={edit} close={() => setEdit(undefined)} save={save} />}
    {taskForm && can.manage && <TaskForm task={taskForm.task} onClose={() => setTaskForm(undefined)}
      preset={{ title: taskForm.node.title, description: taskForm.node.note, project_id: map.project_id, client_id: project?.client_id }}
      onSave={values => tasks.save(taskForm.task || null, { ...values, mind_node_id: taskForm.node.id })} />}
    {show && <Presentation tree={full} title={map.title} close={() => setShow(false)} />}
    {download && <Dialog open title="Exportar mapa" onClose={() => setDownload(false)}>
      <div className="grid gap-3"><p className="mb-1 text-muted">A exportação inclui todos os ramos, mesmo os recolhidos.</p>
        <Button icon={<Image size={17} />} onClick={() => void exportFile('png')}>Imagem do mapa (PNG)</Button>
        <Button icon={<FileText size={17} />} onClick={() => void exportFile('txt')}>Tópicos e anotações (TXT)</Button></div>
    </Dialog>}
  </div>;
}
