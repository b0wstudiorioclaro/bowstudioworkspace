import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { appUrl, friendlyError, supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { AuthLayout } from '@/layouts/AuthLayout';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';

/** Pede o link de recuperação. A resposta é igual para e-mails cadastrados ou não. */
export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true); setError('');
    const { error: failure } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: appUrl() });
    setLoading(false);
    if (failure && !/not found/i.test(failure.message)) setError(friendlyError(failure)); else setSent(true);
  };
  return (
    <AuthLayout title="Recuperar senha" description={sent ? 'Se houver uma conta com esse e-mail, enviamos um link para criar uma nova senha.' : 'Informe seu e-mail e enviaremos um link para criar uma nova senha.'} footer={<Link to="/login">Voltar ao login</Link>}>
      {!sent && (
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <TextField label="E-mail" type="email" autoComplete="email" required autoFocus value={email} onChange={event => setEmail(event.target.value)} />
          {error && <p role="alert" className="text-[var(--red)]">{error}</p>}
          <Button variant="primary" type="submit" loading={loading} disabled={!email}>Enviar link</Button>
        </form>
      )}
    </AuthLayout>
  );
}

/** Define a nova senha depois do link de recuperação (o Supabase abre a sessão de recuperação). */
export function ResetPasswordPage() {
  const navigate = useNavigate();
  const { session } = useAuth();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (password.length < 8) { setError('Use pelo menos 8 caracteres.'); return; }
    if (password !== confirmation) { setError('As senhas precisam ser iguais.'); return; }
    setLoading(true); setError('');
    const { error: failure } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (failure) { setError(friendlyError(failure)); return; }
    navigate('/', { replace: true });
  };
  if (!session) return <AuthLayout title="Link expirado" description="Peça um novo link de recuperação para criar sua senha." footer={<Link to="/recuperar-senha">Pedir novo link</Link>}><span /></AuthLayout>;
  return (
    <AuthLayout title="Criar nova senha">
      <form onSubmit={submit} className="grid gap-4" noValidate>
        <TextField label="Nova senha" type="password" autoComplete="new-password" autoFocus required value={password} onChange={event => setPassword(event.target.value)} hint="Pelo menos 8 caracteres." />
        <TextField label="Confirmar nova senha" type="password" autoComplete="new-password" required value={confirmation} onChange={event => setConfirmation(event.target.value)} />
        {error && <p role="alert" className="text-[var(--red)]">{error}</p>}
        <Button variant="primary" type="submit" loading={loading}>Salvar senha</Button>
      </form>
    </AuthLayout>
  );
}
