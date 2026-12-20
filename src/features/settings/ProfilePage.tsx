import { useState, type FormEvent } from 'react';
import { LogOut } from 'lucide-react';
import { friendlyError, supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { PhotoButton } from '@/components/ui/PhotoButton';
import { Avatar, PageHeader, Panel } from '@/components/ui/Layout';
import { ROLE } from '@/utils/labels';
import { PartnerSignaturePanel } from './PartnerSignaturePanel';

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
              <PhotoButton className="justify-self-start" /></div>
          </div>
          <form onSubmit={saveName} className="grid gap-3"><TextField label="Nome" required value={name} onChange={event => setName(event.target.value)} /><Button variant="primary" type="submit" loading={busy === 'name'} className="justify-self-start">Salvar</Button></form>
        </Panel>
        <Panel title="Senha">
          <form onSubmit={changePassword} className="grid gap-3"><TextField label="Nova senha" type="password" autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} hint="Pelo menos 8 caracteres." /><Button type="submit" loading={busy === 'password'} className="justify-self-start">Alterar senha</Button></form>
        </Panel>
      </div>
      {membership.role === 'owner' && <PartnerSignaturePanel fallback={profile?.full_name || ''} />}
    </>
  );
}
