import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { permissionsFor, type Permissions } from '@/utils/permissions';
import type { Membership } from '@/types';

interface OrgState {
  memberships: Membership[];
  current: Membership | null;
  loading: boolean;
  error: string;
  can: Permissions;
  select: (organizationId: string) => void;
  reload: () => Promise<void>;
}

const OrgContext = createContext<OrgState | null>(null);
const KEY = 'bow-org';

export function OrgProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [selected, setSelected] = useState<string>(() => localStorage.getItem(KEY) || '');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    if (!user) { setMemberships([]); setLoading(false); return; }
    setLoading(true);
    const { data, error: failure } = await supabase.from('organization_members')
      .select('id, organization_id, user_id, role, status, can_view_finance, client_id, access, organization:organizations(id, name, slug, logo_url, settings, created_at)')
      .eq('user_id', user.id).eq('status', 'active');
    setError(failure ? failure.message : '');
    setMemberships((data as unknown as Membership[]) || []);
    setLoading(false);
  }, [user]);

  useEffect(() => { void reload(); }, [reload]);

  const current = memberships.find(item => item.organization_id === selected) || memberships[0] || null;
  const select = (organizationId: string) => { setSelected(organizationId); localStorage.setItem(KEY, organizationId); };
  const value = useMemo<OrgState>(() => ({ memberships, current, loading, error, can: permissionsFor(current), select, reload }), [memberships, current, loading, error, reload]);
  return <OrgContext.Provider value={value}>{children}</OrgContext.Provider>;
}

export function useOrg() {
  const value = useContext(OrgContext);
  if (!value) throw new Error('useOrg precisa do OrgProvider.');
  return value;
}

/** Organização ativa garantida nas páginas internas. */
export function useCurrentOrg() {
  const { current, can } = useOrg();
  if (!current) throw new Error('Nenhuma organização ativa.');
  return { orgId: current.organization_id, membership: current, can };
}
