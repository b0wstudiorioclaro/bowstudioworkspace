import { useState, type FormEvent } from 'react';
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
import { layoutTree, nodeColor, tones } from './layout';
import { exportMap } from './export';
import { MapCanvas, Presentation } from './MapCanvas';

interface Edit { node: MindNode; child: boolean }
function TopicForm({ edit, close, save }: { edit: Edit; close: () => void; save: (title: string, note: string) => Promise<void> }) {
  const [title, setTitle] = useState(edit.child ? '' : edit.node.title);
  const [note, setNote] = useState(edit.child ? '' : edit.node.note);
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
  return <Dialog open title={edit.child ? 'Adicionar tópico filho' : 'Editar tópico'} onClose={close}
    footer={<><Button onClick={close}>Cancelar</Button><Button type="submit" form="topic-form" variant="primary" loading={busy}>{edit.child ? 'Adicionar' : 'Salvar'}</Button></>}>
    <form id="topic-form" className="grid gap-4" onSubmit={submit}>
      {edit.child && <p className="text-muted [overflow-wrap:anywhere]">Filho de <strong className="text-ink">{edit.node.title}</strong></p>}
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
  const [edit, setEdit] = useState<Edit>();
  const [taskForm, setTaskForm] = useState<{ node: MindNode; task?: Task }>();
  const [show, setShow] = useState(false);
  const [download, setDownload] = useState(false);
  const [colorBusy, setColorBusy] = useState(false);
  const full = layoutTree(nodes.rows);
  const visible = hidden.size ? layoutTree(nodes.rows, hidden) : full;
  const selected = visible.items.find(item => item.node.id === selection) || visible.items[0];
  if (!selected) return <ErrorBanner message="O tópico central está indisponível." onRetry={nodes.reload} />;
  const active = selected.node;
  const linked = new Set(tasks.rows.flatMap(t => t.mind_node_id ? [t.mind_node_id] : []));
  const task = tasks.rows.find(t => t.mind_node_id === active.id);
  const report = (reason: unknown) => notify(friendlyError(reason), { error: true });
  const toggle = (id: string) => {
    const next = new Set(hidden);
    if (next.has(id)) next.delete(id); else next.add(id);
    setHidden(next); choose(id);
  };
  const add = (node: MindNode) => setEdit({ node, child: true });
  const rename = (node: MindNode) => setEdit({ node, child: false });
  const save = async (title: string, note: string) => {
    if (!edit) return;
    if (edit.child) {
      const row = await nodes.insert({ map_id: map.id, parent_id: edit.node.id, title, note, color: 'neutral' });
      setHidden(current => { const next = new Set(current); next.delete(edit.node.id); return next; });
      choose(row.id);
    } else {
      await nodes.update(edit.node.id, { title, note }, edit.node.updated_at);
      choose(edit.node.id);
    }
  };
  const recolor = async (color: NodeColor) => {
    if (color === active.color) return;
    setColorBusy(true);
    try { await nodes.update(active.id, { color }, active.updated_at); }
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
        edit={can.manage ? rename : undefined} add={can.manage ? add : undefined} />
      {can.manage && <div className="mind-toolbar" role="group" aria-label="Ações do tópico selecionado">
        <Button variant="primary" icon={<Plus size={17} />} onClick={() => add(active)}>Filho</Button>
        <Button variant="ghost" icon={<Pencil size={16} />} onClick={() => rename(active)}>Editar tópico</Button>
        <div className="mind-colors" role="group" aria-label="Cor do tópico">{(Object.keys(tones) as NodeColor[]).map(color =>
          <button type="button" key={color} disabled={colorBusy} aria-pressed={color === active.color} aria-label={tones[color]} title={tones[color]}
            onClick={() => void recolor(color)}><span style={{ background: nodeColor(color) }}>{color === active.color && <Check size={15} strokeWidth={3} />}</span></button>)}</div>
        <Button icon={<ListChecks size={17} />} disabled={tasks.loading || !!tasks.error} onClick={() => setTaskForm({ node: active, task })}>
          {task ? 'Ver demanda' : 'Virar demanda'}</Button>
        {active.parent_id && <Button variant="ghost" iconOnly label="Excluir tópico" icon={<Trash2 size={16} />} onClick={() => void remove(false)} />}
      </div>}
    </section>
    {tasks.error && <ErrorBanner message={tasks.error} onRetry={tasks.reload} />}
    <div className="mt-4 flex flex-wrap items-start gap-3 px-1">
      <StickyNote size={18} className="mt-1 text-accent" />
      <div className="min-w-0 flex-[1_1_240px] [overflow-wrap:anywhere]" aria-live="polite">
        <strong>{active.title}</strong>
        <p className="mt-1 whitespace-pre-wrap text-muted">{active.note || (can.manage ? 'Use “Editar tópico” para adicionar anotações.' : 'Sem anotações.')}</p>
      </div>
      {task && <div className="flex max-w-full flex-wrap items-center gap-2 [overflow-wrap:anywhere]"><ListChecks size={18} />{task.title}<StatusBadge status={displayStatus(task)} /></div>}
    </div>
    {edit && can.manage && <TopicForm edit={edit} close={() => setEdit(undefined)} save={save} />}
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
