import { friendlyError, supabase } from '@/lib/supabase';
import { emitChange } from '@/hooks/useRecords';
import type { Deliverable } from '@/types';

/**
 * Processo padrão de um projeto. Cada etapa escolhida no escopo vira um entregável do projeto
 * (tabela project_deliverables), com status próprio: pendente, em andamento ou concluído.
 */
export const PROJECT_STAGES = ['Reunião de briefing', 'Reunião de arquitetura de informação', 'Primeiro protótipo', 'Desenvolvimento', 'Ajustes finos', 'Entrega'];

/**
 * Deixa as etapas do projeto iguais ao escopo escolhido: cria as novas, remove as desmarcadas
 * e ajusta a ordem. Etapas mantidas conservam o status (e as demandas ligadas a elas).
 */
export async function syncStages(orgId: string, projectId: string, selected: string[], existing: Deliverable[]) {
  const mine = existing.filter(item => item.project_id === projectId);
  const removed = mine.filter(item => !selected.includes(item.title));
  for (const item of removed) {
    const { error } = await supabase.from('project_deliverables').delete().eq('id', item.id).eq('organization_id', orgId);
    if (error) throw new Error(friendlyError(error));
  }
  for (const [position, title] of selected.entries()) {
    const current = mine.find(item => item.title === title);
    if (!current) {
      const { error } = await supabase.from('project_deliverables').insert({ organization_id: orgId, project_id: projectId, title, status: 'pendente', position });
      if (error) throw new Error(friendlyError(error));
    } else if (current.position !== position) {
      const { error } = await supabase.from('project_deliverables').update({ position }).eq('id', current.id).eq('organization_id', orgId);
      if (error) throw new Error(friendlyError(error));
    }
  }
  emitChange('project_deliverables');
}

/** Etapas padrão para um projeto novo criado automaticamente (cliente de projeto). */
export async function createDefaultStages(orgId: string, projectId: string) {
  const { error } = await supabase.from('project_deliverables').insert(PROJECT_STAGES.map((title, position) => ({ organization_id: orgId, project_id: projectId, title, status: 'pendente', position })));
  if (error) throw new Error(friendlyError(error));
  emitChange('project_deliverables');
}
