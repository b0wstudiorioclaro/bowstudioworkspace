import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

/** Foto que cada pessoa escolheu no próprio perfil, por ID de usuário (o RLS limita a quem divide a organização). */
export function useProfileAvatars() {
  const [avatars, setAvatars] = useState<Record<string, string>>({});
  const reload = useCallback(async () => {
    const { data } = await supabase.from('profiles').select('id, avatar_url');
    setAvatars(Object.fromEntries(((data as Array<{ id: string; avatar_url: string | null }> | null) || []).filter(item => item.avatar_url).map(item => [item.id, item.avatar_url!])));
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  return { avatars, reload };
}
