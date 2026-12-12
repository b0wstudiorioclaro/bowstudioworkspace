import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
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
  // Só o ID importa: renovar o token (ex.: ao voltar para a aba) troca o objeto user, mas não a pessoa.
  const userId = user?.id;
  const loadedFor = useRef<string | undefined>(undefined);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [selected, setSelected] = useState<string>(() => localStorage.getItem(KEY) || '');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    if (!userId) { loadedFor.current = undefined; setMemberships([]); setLoading(false); return; }
    // Tela de carregamento só na primeira busca da pessoa; depois a atualização é silenciosa e não desmonta a página.
    if (loadedFor.current !== userId) setLoading(true);
    const { data, error: failure } = await supabase.from('organization_members')
      .select('id, organization_id, user_id, role, status, can_view_finance, client_id, access, organization:organizations(id, name, slug, logo_url, settings, created_at)')
      .eq('user_id', userId).eq('status', 'active');
    setError(failure ? failure.message : '');
    if (!failure || loadedFor.current !== userId) setMemberships((data as unknown as Membership[]) || []);
    loadedFor.current = userId;
    setLoading(false);
  }, [userId]);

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
