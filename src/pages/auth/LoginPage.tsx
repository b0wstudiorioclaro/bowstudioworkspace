import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { friendlyError, isLocalMode, supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { AuthLayout } from '@/layouts/AuthLayout';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { ErrorBanner } from '@/components/ui/Feedback';
import { AuthDivider, GoogleButton } from '@/components/ui/GoogleButton';

const LAST_EMAIL = 'bow-last-email';

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { expired } = useAuth();
  const [email, setEmail] = useState(() => localStorage.getItem(LAST_EMAIL) || '');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);
  // Erro devolvido pelo Google (guardado em index.html antes do roteador limpar a URL).
  const [error, setError] = useState(() => { const saved = sessionStorage.getItem('bow-auth-error'); sessionStorage.removeItem('bow-auth-error'); return saved ? friendlyError(saved) : ''; });
  const [loading, setLoading] = useState(false);
  const from = (location.state as { from?: string } | null)?.from || '/';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!email.trim() || !password) { setError(isLocalMode ? 'Informe o usuário e a senha.' : 'Informe o e-mail e a senha.'); return; }
    setError('');
    setLoading(true);
    const { error: failure } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setLoading(false);
    if (failure) { setError(friendlyError(failure)); return; }
    localStorage.setItem(LAST_EMAIL, email.trim());
    navigate(from, { replace: true });
  };

  return (
    <AuthLayout title="Acesse o workspace"
      footer={<>Ainda não tem conta? <Link to="/criar-conta">Criar conta</Link></>}
      note={isLocalMode ? 'Modo local: os dados ficam salvos neste navegador.' : 'O acesso à organização é liberado por convite.'}>
      {expired && <ErrorBanner message="Sua sessão expirou. Entre novamente para continuar." />}
      <GoogleButton onError={setError} />
      <AuthDivider />
      <form onSubmit={submit} className="grid gap-5" noValidate>
        <TextField label={isLocalMode ? 'Usuário ou e-mail' : 'E-mail'} type={isLocalMode ? 'text' : 'email'} autoCapitalize="none" spellCheck={false} autoComplete="username" placeholder={isLocalMode ? "Seu usuário ou e-mail" : "Seu e-mail"} autoFocus={!email} required value={email} onChange={event => setEmail(event.target.value)} disabled={loading} />
        <div className="relative">
          <TextField label="Senha" type={show ? 'text' : 'password'} autoComplete="current-password" autoFocus={Boolean(email)} required value={password}
            onChange={event => setPassword(event.target.value)} onKeyUp={event => setCaps(event.getModifierState('CapsLock'))} disabled={loading}
            hint={caps ? 'Caps Lock está ativado.' : undefined} className="[&_input]:pr-11" />
          <Button variant="ghost" iconOnly label={show ? 'Ocultar senha' : 'Mostrar senha'} icon={show ? <EyeOff size={18} /> : <Eye size={18} />} className="absolute top-[34px] right-1 !border-transparent" onClick={() => setShow(!show)} />
        </div>
        {error && <p role="alert" className="text-[14px] text-[var(--red)]">{error}</p>}
        <Link to="/recuperar-senha" className="justify-self-center py-1 text-[15px] !font-bold">Esqueci minha senha</Link>
        <Button variant="primary" type="submit" loading={loading} className="w-full">{loading ? 'Entrando…' : 'Entrar'}</Button>
      </form>
    </AuthLayout>
  );
}
