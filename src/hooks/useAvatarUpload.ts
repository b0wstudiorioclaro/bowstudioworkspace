import { useState, type ChangeEvent } from 'react';
import { friendlyError, supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';

/**
 * Troca da foto da própria pessoa (perfil). A imagem vai para o bucket público "avatars",
 * numa pasta com o ID da pessoa (exigido pela política do Storage), com nome novo a cada envio:
 * por isso não usa upsert, que pediria permissão de leitura no bucket.
 */
export function useAvatarUpload(onDone?: () => void) {
  const { user, refreshProfile } = useAuth();
  const notify = useToast();
  const [uploading, setUploading] = useState(false);

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !user) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type) || file.size > 2 * 1024 * 1024) { notify('Use uma imagem PNG, JPG ou WebP de até 2 MB.', { error: true }); return; }
    setUploading(true);
    const path = `${user.id}/avatar-${Date.now()}.${file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1]}`;
    const sent = await supabase.storage.from('avatars').upload(path, file, { contentType: file.type, cacheControl: '31536000' });
    if (sent.error) { setUploading(false); notify(friendlyError(sent.error), { error: true }); return; }
    const url = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
    const { error } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', user.id);
    setUploading(false);
    if (error) { notify(friendlyError(error), { error: true }); return; }
    notify('Foto atualizada');
    await refreshProfile();
    onDone?.();
  };

  return { upload, uploading };
}
