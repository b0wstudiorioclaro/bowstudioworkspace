import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { appUrl, friendlyError, supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useOrg } from '@/contexts/OrgContext';
import { AuthLayout } from '@/layouts/AuthLayout';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { Skeleton } from '@/components/ui/Feedback';
import { AuthDivider, GoogleButton } from '@/components/ui/GoogleButton';
import { ROLE } from '@/utils/labels';
import type { OrgRole } from '@/types';

interface InviteInfo { email: string; role: OrgRole; organization: string; expired: boolean; accepted: boolean }

/** Cadastro por convite: o banco recusa cadastros sem convite pendente para o e-mail. */
export default function InvitePage() {
  const { token = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { reload } = useOrg();
  const [invite, setInvite] = useState<InviteInfo | null | undefined>(undefined);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    supabase.rpc('get_invitation', { invite_token: token }).then(({ data }) => setInvite((data as InviteInfo) || null), () => setInvite(null));
  }, [token]);

  const strength = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z0-9]/].filter(rule => rule.test(password)).length;
  const weak = password.length < 8 || strength < 2;

  const signup = async (event: FormEvent) => {
    event.preventDefault();
    if (!invite) return;
    if (weak) { setError('Use pelo menos 8 caracteres, misturando letras e números.'); return; }
    if (password !== confirmation) { setError('As senhas precisam ser iguais.'); return; }
    setLoading(true); setError('');
    const { data, error: failure } = await supabase.auth.signUp({ email: invite.email, password, options: { data: { full_name: name.trim() }, emailRedirectTo: appUrl() } });
    setLoading(false);
    if (failure) { setError(friendlyError(failure)); return; }
    // Sem confirmação por e-mail (modo local ou projeto sem confirmação), a sessão já vem aberta.
    if (data.session) { await reload(); navigate('/', { replace: true }); } else setSent(true);
  };
  const accept = async () => {
    setLoading(true); setError('');
    const { error: failure } = await supabase.rpc('accept_invitation', { invite_token: token });
    setLoading(false);
    if (failure) { setError(friendlyError(failure)); return; }
    await reload();
    navigate('/', { replace: true });
  };

  if (invite === undefined) return <AuthLayout title="Convite"><Skeleton rows={3} /></AuthLayout>;
  if (!invite || invite.expired || invite.accepted) {
    return <AuthLayout title="Convite indisponível" description={invite?.accepted ? 'Este convite já foi usado. Entre com sua conta.' : 'O convite expirou ou não existe. Peça um novo ao responsável pela organização.'} footer={<Link to="/login">Ir para o login</Link>}><span /></AuthLayout>;
  }
  if (sent) {
    return <AuthLayout title="Confirme seu e-mail" description={`Enviamos um link de confirmação para ${invite.email}. Abra o link para ativar a conta e entrar em ${invite.organization}.`} footer={<Link to="/login">Voltar ao login</Link>}><span /></AuthLayout>;
  }
  if (user) {
    return (
      <AuthLayout title={`Entrar em ${invite.organization}`} description={`Convite para ${invite.email} como ${ROLE[invite.role]}.`}>
        {error && <p role="alert" className="text-[var(--red)]">{error}</p>}
        <Button variant="primary" loading={loading} onClick={accept}>Aceitar convite</Button>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout title="Criar sua conta" description={`Você foi convidado para ${invite.organization} como ${ROLE[invite.role]}.`} footer={<Link to="/login">Já tenho conta</Link>}>
      <GoogleButton email={invite.email} label="Continuar com Google" onError={setError} />
      <p className="text-[13px] text-[var(--muted)]">Use a conta Google de {invite.email}. Outro e-mail não é aceito pelo convite.</p>
      <AuthDivider />
      <form onSubmit={signup} className="grid gap-4" noValidate>
        <TextField label="E-mail" value={invite.email} readOnly />
        <TextField label="Nome" autoComplete="name" required autoFocus value={name} onChange={event => setName(event.target.value)} />
        <TextField label="Senha" type="password" autoComplete="new-password" required value={password} onChange={event => setPassword(event.target.value)}
          hint={password ? (weak ? 'Fraca: use 8 caracteres ou mais, com letras e números.' : strength >= 3 && password.length >= 12 ? 'Forte' : 'Razoável') : 'Pelo menos 8 caracteres.'} />
        <TextField label="Confirmar senha" type="password" autoComplete="new-password" required value={confirmation} onChange={event => setConfirmation(event.target.value)}
          error={confirmation && confirmation !== password ? 'As senhas precisam ser iguais.' : undefined} />
        <p className="text-[13px] text-[var(--muted)]">Ao criar a conta você aceita os Termos de Uso e a Política de Privacidade do BØW Studio.</p>
        {error && <p role="alert" className="text-[var(--red)]">{error}</p>}
        <Button variant="primary" type="submit" loading={loading} disabled={!name || !password}>Criar conta</Button>
      </form>
    </AuthLayout>
  );
}
