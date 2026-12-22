import { friendlyError, supabase } from '@/lib/supabase';
import { emitChange } from '@/hooks/useRecords';
import type { ProjectLink } from '@/types';
import { projectUrl } from './media';

const same = (value: string | null | undefined) => { try { return projectUrl(value || ''); } catch { return ''; } };

/**
 * Leva os links de materiais do projeto para os Arquivos do cliente, sem repetir
 * endereços que o cliente já tem. Retorna quantos links foram acrescentados.
 */
export async function linkMaterialsToClient(orgId: string, clientId: string | null, projectName: string, links: ProjectLink[]) {
  const materials = links.filter(item => item.kind === 'materiais');
  if (!clientId || !materials.length) return 0;
  const { data, error } = await supabase.from('client_files').select('url').eq('organization_id', orgId).eq('client_id', clientId).eq('kind', 'link');
  if (error) throw new Error(friendlyError(error));
  const known = new Set((data || []).map(row => same(row.url as string)).filter(Boolean));
  const rows = materials.filter(item => !known.has(same(item.url))).map(item => ({
    organization_id: orgId, client_id: clientId, kind: 'link', url: item.url,
    name: (item.label || `Materiais · ${projectName}`).slice(0, 200)
  }));
  if (!rows.length) return 0;
  const insert = await supabase.from('client_files').insert(rows);
  if (insert.error) throw new Error(friendlyError(insert.error));
  emitChange('client_files');
  return rows.length;
}
