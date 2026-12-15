import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useTableChanges } from '@/hooks/useRecords';
import type { ClientContract } from '@/types';

/** Contratos dos clientes por ID do cliente (só para quem vê o financeiro; a RLS confirma). Atualiza ao vivo. */
export function useContracts() {
  const { can, orgId } = useCurrentOrg();
  const [contracts, setContracts] = useState<Record<string, ClientContract>>({});
  const load = useCallback(async () => {
    if (!can.finance) return;
    const { data } = await supabase.from('client_contracts').select('*').eq('organization_id', orgId);
    setContracts(Object.fromEntries(((data as ClientContract[] | null) || []).map(item => [item.client_id, item])));
  }, [can.finance, orgId]);
  useEffect(() => { void load(); }, [load]);
  useTableChanges('client_contracts', () => { void load(); }, can.finance);
  return contracts;
}
