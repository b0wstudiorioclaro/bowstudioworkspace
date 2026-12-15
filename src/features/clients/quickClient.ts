import { friendlyError, supabase } from '@/lib/supabase';
import { emitChange } from '@/hooks/useRecords';

export const nameKey = (value: string) => value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');

// Recheck on submit, including retries after a project or LP failed to save.
export async function quickClient(orgId: string, raw: string, landing = false) {
  const name = raw.trim().replace(/\s+/g, ' ');
  if (!name) throw new Error('Informe o nome do cliente.');
  const result = await supabase.from('clients').select('id,name,status').eq('organization_id', orgId).is('archived_at', null);
  if (result.error) throw new Error(friendlyError(result.error));
  const matches = result.data.filter(item => nameKey(item.name) === nameKey(name));
  if (matches.length > 1 || matches[0]?.status === 'encerrado') throw new Error('Confira o cadastro existente em Clientes antes de vincular.');
  if (matches.length) return String(matches[0].id);
  const { data, error } = await supabase.from('clients').insert({
    organization_id: orgId, name, category: 'projeto', status: 'ativo',
    services: landing ? ['Landing Page'] : []
  }).select('id').single();
  if (error) throw new Error(friendlyError(error));
  emitChange('clients');
  return String(data.id);
}
