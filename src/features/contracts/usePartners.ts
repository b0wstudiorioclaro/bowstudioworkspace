import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useRecords } from '@/hooks/useRecords';
import { supabase } from '@/lib/supabase';
import type { PartnerSignature } from '@/types';

/** Sócios ativos e as assinaturas que deixaram prontas no perfil, na mesma ordem usada pelo contrato. */
export function usePartners() {
  const { can, orgId, membership } = useCurrentOrg();
  const { user } = useAuth();
  const records = useRecords<PartnerSignature>('partner_signatures', { enabled: can.finance });
  const [owners, setOwners] = useState<string[] | null>(null);
  useEffect(() => {
    if (!can.finance) return;
    void supabase.from('organization_members').select('user_id, created_at').eq('organization_id', orgId).eq('role', 'owner').eq('status', 'active').order('created_at')
      .then(({ data }) => setOwners(((data as Array<{ user_id: string }> | null) || []).map(item => item.user_id)));
  }, [can.finance, orgId]);
  return useMemo(() => {
    const rows = (owners ?? []).map(id => records.rows.find(row => row.user_id === id)).filter(row => row !== undefined);
    const signed = rows.filter(row => row.signature).length;
    return {
      loading: records.loading || !owners, error: records.error, owners: owners?.length ?? 0, signed,
      mine: rows.find(row => row.user_id === user?.id), isPartner: membership.role === 'owner',
      people: rows.map(row => ({ name: row.legal_name, tax_id: row.tax_id }))
    };
  }, [owners, records.rows, records.loading, records.error, user?.id, membership.role]);
}
