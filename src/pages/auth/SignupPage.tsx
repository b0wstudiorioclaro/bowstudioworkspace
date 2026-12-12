import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { appUrl, friendlyError, isLocalMode, supabase } from '@/lib/supabase';
import { useOrg } from '@/contexts/OrgContext';
import { AuthLayout } from '@/layouts/AuthLayout';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { AuthDivider, GoogleButton } from '@/components/ui/GoogleButton';

/**
 * Cadastro pela tela de login.
 * Modo equipe: o banco só aceita e-mails com convite pendente e já liga a conta à organização.
 * Modo local: a conta fica neste navegador; sem convite, a pessoa cria a própria organização em seguida.
 */
export default function SignupPage() {
  const navigate = useNavigate();
  const { reload } = useOrg();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState('');

  const strength = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z0-9]/].filter(rule => rule.test(password)).length;
  const weak = password.length < 8 || strength < 2;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const address = email.trim().toLowerCase();
    if (!name.trim() || !address || !password) { setError('Preencha nome, e-mail e senha.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) { setError('Informe um e-mail válido.'); return; }
    if (weak) { setError('Use pelo menos 8 caracteres, misturando letras e números.'); return; }
    // A divergência já aparece no próprio campo; aqui só avisa quando a confirmação ficou vazia.
    if (password !== confirmation) { setError(confirmation ? '' : 'Confirme a senha.'); return; }
    setLoading(true); setError('');
    const { data, error: failure } = await supabase.auth.signUp({ email: address, password, options: { data: { full_name: name.trim() }, emailRedirectTo: appUrl() } });
    setLoading(false);
    if (failure) { setError(friendlyError(failure)); return; }
    if (data.session) { await reload(); navigate('/', { replace: true }); } else setSent(address);
  };

  if (sent) {
    return <AuthLayout title="Confirme seu e-mail" description={`Enviamos um link de confirmação para ${sent}. Abra o link para ativar a conta.`} footer={<Link to="/login" className="font-bold">Voltar ao login</Link>}><span /></AuthLayout>;
  }
  return (
    <AuthLayout title="Criar conta"
      description={isLocalMode ? 'A conta fica salva neste navegador. Se você não tiver convite, cria sua organização no próximo passo.' : 'Use o e-mail em que você recebeu o convite da sua organização.'}
      footer={<>Já tem conta? <Link to="/login" className="font-bold">Entrar</Link></>}>
      <GoogleButton label="Criar conta com Google" onError={setError} />
      <AuthDivider />
      <form onSubmit={submit} className="grid gap-5" noValidate>
        <TextField label="Nome" autoComplete="name" required autoFocus value={name} onChange={event => setName(event.target.value)} disabled={loading} />
        <TextField label="E-mail" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} required value={email} onChange={event => setEmail(event.target.value)} disabled={loading} />
        <TextField label="Senha" type="password" autoComplete="new-password" required value={password} onChange={event => setPassword(event.target.value)} disabled={loading}
          hint={password ? (weak ? 'Fraca: use 8 caracteres ou mais, com letras e números.' : strength >= 3 && password.length >= 12 ? 'Forte' : 'Razoável') : 'Pelo menos 8 caracteres, com letras e números.'} />
        <TextField label="Confirmar senha" type="password" autoComplete="new-password" required value={confirmation} onChange={event => setConfirmation(event.target.value)} disabled={loading}
          error={confirmation && confirmation !== password ? 'As senhas precisam ser iguais.' : undefined} />
        {error && <p role="alert" className="text-[14px] text-[var(--red)]">{error}</p>}
        <Button variant="primary" type="submit" loading={loading} className="min-h-11 w-full text-[14px]">{loading ? 'Criando…' : 'Criar conta'}</Button>
      </form>
    </AuthLayout>
  );
}
