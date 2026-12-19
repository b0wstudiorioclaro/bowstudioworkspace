import { supabase } from '@/lib/supabase';
import { downloadBlob } from '@/utils/csv';
import type { Permissions } from '@/utils/permissions';

/** Tabelas do backup completo da organização (só o que o perfil pode ler entra no arquivo). */
export const BACKUP_TABLES = ['clients', 'client_contracts', 'contracts', 'client_files', 'projects', 'mind_maps', 'mind_nodes', 'project_deliverables', 'tasks', 'task_comments', 'events', 'leads', 'campaigns', 'campaign_costs', 'landing_pages', 'briefings', 'briefing_responses', 'approvals', 'transactions', 'team_members', 'finance_settings'];

/** Baixa um JSON com todos os registros da organização. */
export async function downloadBackup(orgId: string, can: Permissions) {
  const data: Record<string, unknown> = { exported_at: new Date().toISOString(), organization_id: orgId };
  for (const table of BACKUP_TABLES) {
    if (!can.finance && ['contracts', 'client_contracts', 'campaign_costs', 'transactions', 'finance_settings'].includes(table)) continue;
    if (!can.crm && table === 'leads') continue;
    if (!can.view('demandas') && ['mind_maps', 'mind_nodes'].includes(table)) continue;
    const { data: rows, error } = await supabase.from(table).select('*').eq('organization_id', orgId).limit(20000);
    if (!error) data[table] = rows;
  }
  downloadBlob(`backup-bow-${new Date().toISOString().slice(0, 10)}.json`, new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
}
