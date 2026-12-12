import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Copy, KeyRound, Mail, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { appUrl, friendlyError, isLocalMode, supabase } from '@/lib/supabase';
import { Dialog } from '@/components/ui/Dialog';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { useLookups } from '@/hooks/useLookups';
import { useConfirm } from '@/components/ui/Confirm';
import { Button } from '@/components/ui/Button';
import { SelectField, TextField } from '@/components/ui/Field';
import { AccessEditor } from '@/features/settings/AccessEditor';
import { AREAS, DEFAULT_STAFF_ACCESS, levelOf, type AccessMap } from '@/utils/permissions';
import { Skeleton } from '@/components/ui/Feedback';
import { Badge } from '@/components/ui/StatusBadge';
import { date } from '@/utils/format';
import { ROLE, ROLE_HINT } from '@/utils/labels';
import type { Invitation, Membership, OrgRole } from '@/types';

type MemberRow = Membership & { profile: { full_name: string } | null };
// Sócio vê tudo; funcionário recebe o acesso por área; cliente vê só o que é dele.
const INVITABLE: OrgRole[] = ['owner', 'collaborator', 'client'];
const STAFF_ROLES: OrgRole[] = ['admin', 'manager', 'collaborator'];
/** Mantém a flag antiga em dia com a área financeiro. */
const financeFlag = (access: AccessMap) => (access.financeiro ?? 'none') !== 'none';
/** Mapa completo de uma pessoa da equipe (áreas sem valor viram "sem acesso"). */
const fullAccess = (member: Pick<Membership, 'role' | 'access'>): AccessMap => Object.fromEntries(AREAS.map(area => [area.key, levelOf(member, area.key)]));
export const inviteLink = (token: string) => `${appUrl()}#/convite/${token}`;
const inviteMail = (item: Invitation, organization: string) => `mailto:${encodeURIComponent(item.email)}?subject=${encodeURIComponent(`Convite para ${organization} no BØW Studio`)}&body=${encodeURIComponent(`Olá! Você recebeu um convite para ${organization} como ${ROLE[item.role]}.\n\nCrie sua conta por este link (válido até ${date(item.expires_at)}):\n${inviteLink(item.token)}`)}`;

/** Convites, papéis e acesso por área (somente sócios; o RLS também exige sócio). */
export function MembersSection() {
  const { orgId, membership } = useCurrentOrg();
  const { user } = useAuth();
  const notify = useToast();
  const confirm = useConfirm();
  const { clientOptions } = useLookups();
  const [members, setMembers] = useState<MemberRow[] | null>(null);
  const [invites, setInvites] = useState<Invitation[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<OrgRole>('collaborator');
  const [clientId, setClientId] = useState('');
  const [access, setAccess] = useState<AccessMap>(DEFAULT_STAFF_ACCESS);
  const [editingAccess, setEditingAccess] = useState<{ member: MemberRow; access: AccessMap } | null>(null);
  const [saving, setSaving] = useState(false);
  const [fullName, setFullName] = useState('');
  const [initialPassword, setInitialPassword] = useState('');
  const [resetting, setResetting] = useState<MemberRow | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const load = useCallback(async () => {
    const [memberQuery, inviteQuery] = await Promise.all([
      supabase.from('organization_members').select('*, profile:profiles(full_name)').eq('organization_id', orgId).order('created_at'),
      supabase.from('invitations').select('*').eq('organization_id', orgId).is('accepted_at', null).order('created_at', { ascending: false })
    ]);
    setMembers((memberQuery.data as unknown as MemberRow[]) || []);
    setInvites((inviteQuery.data as Invitation[]) || []);
  }, [orgId]);
  useEffect(() => { void load(); }, [load]);

  const invite = async (event: FormEvent) => {
    event.preventDefault();
    if (role === 'client' && !clientId) { notify('Escolha o cliente que esta pessoa vai acompanhar.', { error: true }); return; }
    if (isLocalMode) {
      // Modo local: sem e-mail, o owner cria o acesso com uma senha inicial.
      if (initialPassword.length < 8) { notify('Use uma senha inicial com pelo menos 8 caracteres.', { error: true }); return; }
      setSaving(true);
      const { error } = await supabase.rpc('local_create_user', { organization_id: orgId, email, full_name: fullName.trim() || email, password: initialPassword, role, client_id: role === 'client' ? clientId : null, can_view_finance: role === 'collaborator' && financeFlag(access), access: role === 'collaborator' ? access : {} });
      setSaving(false);
      if (error) { notify(friendlyError(error), { error: true }); return; }
      notify('Acesso criado. Passe o usuário e a senha inicial para a pessoa.');
      setEmail(''); setFullName(''); setInitialPassword(''); setAccess(DEFAULT_STAFF_ACCESS); void load();
      return;
    }
    setSaving(true);
    const { data, error } = await supabase.from('invitations').insert({ organization_id: orgId, email: email.trim().toLowerCase(), role, client_id: role === 'client' ? clientId : null, can_view_finance: role === 'collaborator' && financeFlag(access), access: role === 'collaborator' ? access : {}, invited_by: user?.id }).select('token').single();
    setSaving(false);
    if (error) { notify(friendlyError(error), { error: true }); return; }
    await navigator.clipboard.writeText(inviteLink(data.token)).catch(() => undefined);
    notify('Convite criado e link copiado. Envie para a pessoa.');
    setEmail(''); setAccess(DEFAULT_STAFF_ACCESS); void load();
  };
  const change = async (member: MemberRow, values: Partial<Membership>) => {
    const { error } = await supabase.from('organization_members').update(values).eq('id', member.id);
    if (error) notify(friendlyError(error), { error: true }); else { notify('Acesso atualizado'); void load(); }
  };

  if (!members) return <Skeleton />;
  return (
    <div className="grid gap-6">
      <form onSubmit={invite} className="grid gap-3 rounded-2xl border border-[var(--line)] p-4 md:grid-cols-2">
        <h3 className="md:col-span-2">{isLocalMode ? 'Criar acesso' : 'Convidar pessoa'}</h3>
        {isLocalMode && <TextField label="Nome" required value={fullName} onChange={event => setFullName(event.target.value)} />}
        <TextField label={isLocalMode ? 'Usuário ou e-mail' : 'E-mail'} type={isLocalMode ? 'text' : 'email'} required value={email} onChange={event => setEmail(event.target.value)} />
        {isLocalMode && <TextField label="Senha inicial" type="password" autoComplete="new-password" required value={initialPassword} onChange={event => setInitialPassword(event.target.value)} hint="Pelo menos 8 caracteres. A pessoa troca em Perfil." />}
        <SelectField label="Papel" value={role} options={INVITABLE.map(value => ({ value, label: ROLE[value] }))} hint={ROLE_HINT[role]} onChange={event => setRole(event.target.value as OrgRole)} />
        {role === 'client' && <SelectField label="Cliente" required value={clientId} options={clientOptions} placeholder="Selecione" onChange={event => setClientId(event.target.value)} />}
        {role === 'collaborator' && <div className="md:col-span-2"><AccessEditor name="essa pessoa" value={access} onChange={setAccess} /></div>}
        {role === 'owner' && <p className="md:col-span-2 text-[13px] text-[var(--muted)]">Sócios veem e editam todas as áreas, inclusive o financeiro, e gerenciam os acessos da equipe.</p>}
        <div className="md:col-span-2"><Button variant="primary" type="submit" icon={<UserPlus size={16} />} loading={saving} disabled={!email}>{isLocalMode ? 'Criar acesso' : 'Criar convite'}</Button></div>
      </form>
      {invites.length > 0 && (
        <div className="grid gap-2"><h3>Convites pendentes</h3>
          {invites.map(item => (
            <div key={item.id} className="flex flex-wrap items-center gap-2 border-t border-[var(--line)] py-2">
              <span className="flex-1"><strong>{item.email}</strong><small className="block text-[var(--muted)]">{ROLE[item.role]} · expira em {date(item.expires_at)}</small></span>
              <a className="btn" href={inviteMail(item, membership.organization?.name || 'a organização')}><Mail size={15} aria-hidden />Enviar por e-mail</a>
              <Button icon={<Copy size={15} />} onClick={() => navigator.clipboard.writeText(inviteLink(item.token)).then(() => notify('Link do convite copiado'))}>Copiar link</Button>
              <Button variant="ghost" iconOnly label={`Cancelar convite de ${item.email}`} icon={<Trash2 size={15} />} onClick={async () => { if (await confirm({ title: 'Cancelar convite?', message: `O link enviado para ${item.email} deixa de funcionar.`, confirm: 'Cancelar convite' })) { await supabase.from('invitations').delete().eq('id', item.id); void load(); } }} />
            </div>
          ))}
        </div>
      )}
      <div className="grid gap-2"><h3>Pessoas com acesso</h3>
        {members.map(member => {
          const self = member.user_id === user?.id;
          return (
            <div key={member.id} className="flex flex-wrap items-center gap-3 border-t border-[var(--line)] py-2">
              <span className="min-w-40 flex-1"><strong>{member.profile?.full_name || 'Sem nome'}{self && ' (você)'}</strong><small className="block text-[var(--muted)]">{member.status === 'active' ? 'Ativo' : 'Desativado'}</small></span>
              {self ? <Badge tone="purple">{ROLE[member.role]}</Badge> : <>
                <select className="control !w-auto" aria-label={`Papel de ${member.profile?.full_name}`} value={member.role} onChange={event => { const next = event.target.value as OrgRole; void change(member, STAFF_ROLES.includes(next) && !Object.keys(member.access || {}).length ? { role: next, access: DEFAULT_STAFF_ACCESS } : { role: next }); }}>
                  {[...new Set([...INVITABLE, member.role])].filter(value => value !== 'client' || member.client_id).map(value => <option key={value} value={value}>{ROLE[value]}</option>)}
                </select>
                {STAFF_ROLES.includes(member.role) && <Button icon={<ShieldCheck size={15} />} onClick={() => setEditingAccess({ member, access: fullAccess(member) })}>Acessos</Button>}
                {isLocalMode && <Button variant="ghost" icon={<KeyRound size={15} />} onClick={() => { setNewPassword(''); setResetting(member); }}>Redefinir senha</Button>}
                <Button variant="ghost" onClick={() => void change(member, { status: member.status === 'active' ? 'disabled' : 'active' })}>{member.status === 'active' ? 'Desativar' : 'Reativar'}</Button>
                <Button variant="ghost" iconOnly label={`Remover ${member.profile?.full_name}`} icon={<Trash2 size={15} />} onClick={async () => { if (await confirm({ title: 'Remover acesso?', message: 'A pessoa perde o acesso a esta organização. A conta dela continua existindo.', confirm: 'Remover' })) { const { error } = await supabase.from('organization_members').delete().eq('id', member.id); if (error) notify(friendlyError(error), { error: true }); else void load(); } }} />
              </>}
            </div>
          );
        })}
      </div>
      <Dialog open={Boolean(editingAccess)} wide title={`Acessos de ${editingAccess?.member.profile?.full_name || 'pessoa'}`} description="Vale assim que salvar. O banco aplica a mesma regra, mesmo fora desta tela." onClose={() => setEditingAccess(null)}
        footer={<><Button onClick={() => setEditingAccess(null)}>Cancelar</Button><Button variant="primary" onClick={async () => {
          if (!editingAccess) return;
          await change(editingAccess.member, { access: editingAccess.access, can_view_finance: financeFlag(editingAccess.access) });
          setEditingAccess(null);
        }}>Salvar acessos</Button></>}>
        {editingAccess && <AccessEditor name={editingAccess.member.profile?.full_name || 'essa pessoa'} value={editingAccess.access} onChange={value => setEditingAccess({ ...editingAccess, access: value })} />}
      </Dialog>
      <Dialog open={Boolean(resetting)} title={`Nova senha para ${resetting?.profile?.full_name || ''}`} onClose={() => setResetting(null)}
        footer={<><Button onClick={() => setResetting(null)}>Cancelar</Button><Button variant="primary" disabled={newPassword.length < 8} onClick={async () => {
          const { error } = await supabase.rpc('local_reset_password', { organization_id: orgId, user_id: resetting?.user_id, password: newPassword });
          if (error) notify(friendlyError(error), { error: true }); else { notify('Senha redefinida'); setResetting(null); }
        }}>Salvar senha</Button></>}>
        <TextField label="Nova senha" type="password" autoComplete="new-password" value={newPassword} onChange={event => setNewPassword(event.target.value)} hint="Pelo menos 8 caracteres." />
      </Dialog>
    </div>
  );
}
