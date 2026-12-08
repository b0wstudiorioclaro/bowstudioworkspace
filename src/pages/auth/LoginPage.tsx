import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { friendlyError, isLocalMode, supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { AuthLayout } from '@/layouts/AuthLayout';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { ErrorBanner } from '@/components/ui/Feedback';

const LAST_EMAIL = 'bow-last-email';

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { expired } = useAuth();
  const [email, setEmail] = useState(() => localStorage.getItem(LAST_EMAIL) || '');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const from = (location.state as { from?: string } | null)?.from || '/';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    const { error: failure } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setLoading(false);
    if (failure) { setError(friendlyError(failure)); return; }
    localStorage.setItem(LAST_EMAIL, email.trim());
    navigate(from, { replace: true });
  };

  return (
    <AuthLayout title="Acesse o workspace" footer={<><Link to="/recuperar-senha">Esqueci minha senha</Link><span className="text-[var(--muted)]">{isLocalMode ? 'Dados salvos neste navegador (SQLite local).' : 'O acesso é por convite da sua organização.'}</span></>}>
      {expired && <ErrorBanner message="Sua sessão expirou. Entre novamente para continuar." />}
      <form onSubmit={submit} className="grid gap-4" noValidate>
        <TextField label={isLocalMode ? 'Usuário ou e-mail' : 'E-mail'} type={isLocalMode ? 'text' : 'email'} autoCapitalize="none" spellCheck={false} autoComplete="username" autoFocus={!email} required value={email} onChange={event => setEmail(event.target.value)} disabled={loading} />
        <div className="relative">
          <TextField label="Senha" type={show ? 'text' : 'password'} autoComplete="current-password" autoFocus={Boolean(email)} required value={password}
            onChange={event => setPassword(event.target.value)} onKeyUp={event => setCaps(event.getModifierState('CapsLock'))} disabled={loading}
            hint={caps ? 'Caps Lock está ativado.' : undefined} className="[&_input]:pr-11" />
          <Button variant="ghost" iconOnly label={show ? 'Ocultar senha' : 'Mostrar senha'} icon={show ? <EyeOff size={18} /> : <Eye size={18} />} className="absolute top-[27px] right-1" onClick={() => setShow(!show)} />
        </div>
        {error && <p role="alert" className="text-[var(--red)]">{error}</p>}
        <Button variant="primary" type="submit" loading={loading} disabled={!email || !password}>{loading ? 'Entrando…' : 'Entrar'}</Button>
      </form>
    </AuthLayout>
  );
}
