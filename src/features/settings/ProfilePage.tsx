import { useState, type ChangeEvent, type FormEvent } from 'react';
import { LogOut, Upload } from 'lucide-react';
import { friendlyError, supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { Avatar, PageHeader, Panel } from '@/components/ui/Layout';
import { ROLE } from '@/utils/labels';

export default function ProfilePage() {
  const { user, profile, refreshProfile, signOut } = useAuth();
  const { membership } = useCurrentOrg();
  const notify = useToast();
  const [name, setName] = useState(profile?.full_name || '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState('');

  const saveName = async (event: FormEvent) => {
    event.preventDefault();
    setBusy('name');
    const { error } = await supabase.from('profiles').update({ full_name: name.trim() }).eq('id', user!.id);
    setBusy('');
    if (error) notify(friendlyError(error), { error: true }); else { notify('Perfil atualizado'); void refreshProfile(); }
  };
  const uploadAvatar = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type) || file.size > 2 * 1024 * 1024) { notify('Use uma imagem PNG, JPG ou WebP de até 2 MB.', { error: true }); return; }
    setBusy('avatar');
    const path = `${user!.id}/avatar-${Date.now()}.${file.type.split('/')[1]}`;
    const upload = await supabase.storage.from('avatars').upload(path, file, { upsert: true, contentType: file.type });
    if (upload.error) { setBusy(''); notify(friendlyError(upload.error), { error: true }); return; }
    const url = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
    const { error } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', user!.id);
    setBusy('');
    if (error) notify(friendlyError(error), { error: true }); else { notify('Foto atualizada'); void refreshProfile(); }
  };
  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    if (password.length < 8) { notify('Use pelo menos 8 caracteres.', { error: true }); return; }
    setBusy('password');
    const { error } = await supabase.auth.updateUser({ password });
    setBusy('');
    if (error) notify(friendlyError(error), { error: true }); else { setPassword(''); notify('Senha alterada'); }
  };

  return (
    <>
      <PageHeader title="Seu perfil" actions={<Button icon={<LogOut size={16} />} onClick={() => void signOut()}>Sair</Button>} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Dados">
          <div className="mb-4 flex items-center gap-4">
            <Avatar name={profile?.full_name || user?.email || '?'} src={profile?.avatar_url} size={64} />
            <div className="grid gap-1"><strong>{user?.email}</strong><small className="text-[var(--muted)]">{ROLE[membership.role]} em {membership.organization?.name}</small>
              <label className="btn cursor-pointer justify-self-start"><Upload size={15} aria-hidden />{busy === 'avatar' ? 'Enviando…' : 'Trocar foto'}<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={uploadAvatar} /></label></div>
          </div>
          <form onSubmit={saveName} className="grid gap-3"><TextField label="Nome" required value={name} onChange={event => setName(event.target.value)} /><Button variant="primary" type="submit" loading={busy === 'name'} className="justify-self-start">Salvar</Button></form>
        </Panel>
        <Panel title="Senha">
          <form onSubmit={changePassword} className="grid gap-3"><TextField label="Nova senha" type="password" autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} hint="Pelo menos 8 caracteres." /><Button type="submit" loading={busy === 'password'} className="justify-self-start">Alterar senha</Button></form>
        </Panel>
      </div>
    </>
  );
}
