import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/types';

interface AuthState {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  recovering: boolean;
  expired: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [recovering, setRecovering] = useState(false);
  const [expired, setExpired] = useState(false);
  const hadSession = useRef(false);
  const leaving = useRef(false);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => { if (active) { hadSession.current = Boolean(data.session); setSession(data.session); setLoading(false); } });
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      // Sessão que some sem logout pedido pela pessoa = expirada (token de atualização inválido).
      if (event === 'SIGNED_OUT' && hadSession.current && !leaving.current) setExpired(true);
      hadSession.current = Boolean(next);
      leaving.current = false;
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') setExpired(false);
      setSession(next);
      setLoading(false);
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);

  const userId = session?.user.id;
  const refreshProfile = async () => {
    if (!userId) { setProfile(null); return; }
    const { data } = await supabase.from('profiles').select('id, full_name, avatar_url').eq('id', userId).maybeSingle();
    setProfile(data as Profile | null);
  };
  useEffect(() => { void refreshProfile(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const value = useMemo<AuthState>(() => ({
    session, user: session?.user ?? null, profile, loading, recovering, expired, refreshProfile,
    signOut: async () => {
      setExpired(false);
      setRecovering(false);
      leaving.current = true;
      await supabase.auth.signOut();
      // Limpa caches sensíveis da sessão anterior (preferências visuais ficam).
      try { sessionStorage.clear(); } catch { /* navegação privada */ }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [session, profile, loading, recovering, expired]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth precisa do AuthProvider.');
  return value;
}
