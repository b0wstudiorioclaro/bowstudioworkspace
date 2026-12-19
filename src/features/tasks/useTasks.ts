import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useConfirm } from '@/components/ui/Confirm';
import { useRecords } from '@/hooks/useRecords';
import type { Task, WorkStatus } from '@/types';

/** Demandas com atualização ao vivo e ações comuns (status com reversão, exclusão com confirmação). */
export function useTasks(includeArchived = false) {
  const records = useRecords<Task>('tasks', { order: { column: 'deadline', ascending: true }, realtime: true, includeArchived });
  const { user } = useAuth();
  const notify = useToast();
  const confirm = useConfirm();
  const changeStatus = async (task: Task, status: WorkStatus) => {
    try {
      await records.update(task.id, { status, completed_at: status === 'concluido' ? new Date().toISOString() : null });
      notify('Status atualizado', { undo: () => records.update(task.id, { status: task.status, completed_at: task.completed_at }) });
    } catch (error) { notify((error as Error).message, { error: true }); }
  };
  const save = async (task: Task | null, values: Partial<Task>) => {
    if (task) await records.update(task.id, values); else await records.insert({ ...values, created_by: user?.id } as Partial<Task>);
    notify(task ? 'Demanda atualizada' : 'Demanda criada');
  };
  const destroy = async (task: Task) => {
    if (!await confirm({ title: 'Excluir demanda?', message: `“${task.title}” será excluída com o checklist e os comentários.` })) return;
    try { await records.remove(task.id); notify('Demanda excluída'); } catch (error) { notify((error as Error).message, { error: true }); }
  };
  return { ...records, changeStatus, save, destroy };
}
