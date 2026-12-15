import { useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Checkbox, SelectField, TextArea, TextField } from '@/components/ui/Field';
import { useLookups } from '@/hooks/useLookups';
import { PRIORITY, STATUS, WORK_STATUSES, options } from '@/utils/labels';
import { uid } from '@/utils/format';
import { useTags } from '@/features/tags/useTags';
import type { ChecklistItem, Priority, Task, WorkStatus } from '@/types';

export const TASK_CATEGORIES = ['Social Media', 'Tráfego Pago', 'Identidade Visual', 'Website', 'Landing Page', 'Edição de vídeo', 'Revisão', 'Interna', 'Outro'];
const statusOptions = WORK_STATUSES.map(value => ({ value, label: STATUS[value].label }));

export type TaskDraft = Partial<Task>;

/** Criação e edição de demanda com checklist. Valida vínculo cliente × projeto antes de gravar. */
export function TaskForm({ task, preset, onClose, onSave }: { task?: Task | null; preset?: TaskDraft; onClose: () => void; onSave: (values: TaskDraft) => Promise<void> }) {
  const { forScope } = useTags();
  // Categorias padrão, tags de Demandas criadas em Configurações e a categoria atual (se for de outra época).
  const categoryOptions = [...new Set([...TASK_CATEGORIES, ...forScope('demandas').map(tag => tag.name), ...(task?.category ? [task.category] : [])])].map(value => ({ value, label: value }));
  const { clients, projects, teamOptions } = useLookups();
  const base = { ...preset, ...task };
  const [values, setValues] = useState({
    title: base.title || '', description: base.description || '', category: base.category || 'Interna', client_id: base.client_id || '', project_id: base.project_id || '',
    assigned_to: base.assigned_to || '', status: base.status || 'pendente', priority: base.priority || 'normal', deadline: base.deadline || '', deadline_time: base.deadline_time?.slice(0, 5) || '', reference_url: base.reference_url || ''
  });
  const [checklist, setChecklist] = useState<ChecklistItem[]>(base.checklist || []);
  const [newItem, setNewItem] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (name: keyof typeof values, value: string) => setValues(current => ({ ...current, [name]: value, ...(name === 'client_id' ? { project_id: '' } : {}) }));
  // Só clientes ativos; numa demanda antiga, o cliente atual continua na lista mesmo se não estiver mais ativo.
  const clientOptions = clients.filter(client => client.status === 'ativo' || client.id === base.client_id).map(client => ({ value: client.id, label: client.name }));
  const projectOptions = projects.filter(project => !values.client_id || project.client_id === values.client_id).map(project => ({ value: project.id, label: project.name }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!values.title.trim()) { setError('Informe o título da demanda.'); return; }
    if (values.deadline_time && !values.deadline) { setError('Informe o prazo junto com o horário.'); return; }
    if (values.reference_url && !/^https?:\/\//i.test(values.reference_url)) { setError('O link de referência precisa começar com http:// ou https://.'); return; }
    setSaving(true); setError('');
    try {
      await onSave({
        title: values.title.trim(), description: values.description.trim() || null, category: values.category, client_id: values.client_id || null, project_id: values.project_id || null,
        assigned_to: values.assigned_to || null, status: values.status as WorkStatus, priority: values.priority as Priority, deadline: values.deadline || null,
        deadline_time: values.deadline_time || null, reference_url: values.reference_url || null, checklist,
        completed_at: values.status === 'concluido' ? task?.completed_at || new Date().toISOString() : null
      });
      onClose();
    } catch (failure) { setError((failure as Error).message); }
    finally { setSaving(false); }
  };

  return (
    <Dialog open drawer title={task ? 'Editar demanda' : 'Nova demanda'} onClose={onClose}
      footer={<>{error && <p role="alert" className="mr-auto text-[var(--red)]">{error}</p>}<Button onClick={onClose}>Cancelar</Button><Button variant="primary" type="submit" form="task-form" loading={saving}>Salvar</Button></>}>
      <form id="task-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <TextField className="sm:col-span-2" label="Título *" value={values.title} onChange={event => set('title', event.target.value)} autoFocus />
        <SelectField label="Cliente" value={values.client_id} options={clientOptions} placeholder="Sem cliente" onChange={event => set('client_id', event.target.value)} />
        <SelectField label="Projeto" value={values.project_id} options={projectOptions} placeholder="Sem projeto" onChange={event => set('project_id', event.target.value)} />
        <SelectField label="Categoria" value={values.category} options={categoryOptions} onChange={event => set('category', event.target.value)} />
        <SelectField label="Responsável" value={values.assigned_to} options={teamOptions} placeholder="Sem responsável" onChange={event => set('assigned_to', event.target.value)} />
        <SelectField label="Status" value={values.status} options={statusOptions} onChange={event => set('status', event.target.value)} />
        <SelectField label="Prioridade" value={values.priority} options={options(PRIORITY)} onChange={event => set('priority', event.target.value)} />
        <TextField label="Prazo" type="date" value={values.deadline} onChange={event => set('deadline', event.target.value)} />
        <TextField label="Horário" type="time" value={values.deadline_time} onChange={event => set('deadline_time', event.target.value)} />
        <TextArea className="sm:col-span-2" label="Briefing" value={values.description} onChange={event => set('description', event.target.value)} />
        <TextField className="sm:col-span-2" label="Link de referência" type="url" placeholder="https://" value={values.reference_url} onChange={event => set('reference_url', event.target.value)} />
        <fieldset className="grid gap-2 sm:col-span-2">
          <legend className="mb-1 text-[13px] font-bold text-[var(--muted)]">Checklist</legend>
          {checklist.map(item => (
            <div key={item.id} className="flex items-center gap-2">
              <div className="flex-1"><Checkbox label={item.title} checked={item.done} onChange={event => setChecklist(list => list.map(entry => entry.id === item.id ? { ...entry, done: event.target.checked } : entry))} /></div>
              <Button variant="ghost" iconOnly label={`Remover ${item.title}`} icon={<Trash2 size={15} />} onClick={() => setChecklist(list => list.filter(entry => entry.id !== item.id))} />
            </div>
          ))}
          <div className="flex gap-2">
            <input className="control" aria-label="Novo item do checklist" placeholder="Novo item" value={newItem} onChange={event => setNewItem(event.target.value)}
              onKeyDown={event => { if (event.key === 'Enter' && newItem.trim()) { event.preventDefault(); setChecklist(list => [...list, { id: uid(), title: newItem.trim(), done: false }]); setNewItem(''); } }} />
            <Button iconOnly label="Adicionar item" icon={<Plus size={16} />} disabled={!newItem.trim()} onClick={() => { setChecklist(list => [...list, { id: uid(), title: newItem.trim(), done: false }]); setNewItem(''); }} />
          </div>
        </fieldset>
      </form>
    </Dialog>
  );
}
