import { useState, type FormEvent } from 'react';
import { friendlyError, supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useOrg } from '@/contexts/OrgContext';
import { AuthLayout } from '@/layouts/AuthLayout';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';

/** Falta de configuração do Supabase: explica o que preencher, sem fingir que está conectado. */
export function NotConfiguredPage() {
  return (
    <AuthLayout title="Conexão pendente" description="O app ainda não tem as variáveis do Supabase.">
      <ol className="grid list-decimal gap-2 pl-5 text-[var(--muted)]">
        <li>Copie <code>.env.example</code> para <code>.env.local</code>.</li>
        <li>Preencha <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> (Supabase → Project Settings → API).</li>
        <li>Rode <code>npm run dev</code> de novo. No GitHub Pages, cadastre as duas como variáveis do repositório.</li>
      </ol>
    </AuthLayout>
  );
}

/** Usuário sem organização: cria a primeira (vira owner) ou aguarda convite. */
export function SetupPage() {
  const { user, signOut } = useAuth();
  const { reload, error: orgError } = useOrg();
  const [name, setName] = useState('BØW Studio');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true); setError('');
    const { error: failure } = await supabase.rpc('create_organization', { org_name: name.trim() });
    setLoading(false);
    if (failure) { setError(friendlyError(failure)); return; }
    await reload();
  };
  return (
    <AuthLayout title="Configure sua organização" description={`Conectado como ${user?.email}. Se você recebeu um convite, abra o link do e-mail. Para começar do zero, crie a organização: você será o sócio responsável por ela.`}
      footer={<button type="button" className="text-[var(--accent)]" onClick={() => void signOut()}>Sair</button>}>
      <form onSubmit={submit} className="grid gap-4">
        <TextField label="Nome da organização" required value={name} onChange={event => setName(event.target.value)} />
        {(error || orgError) && <p role="alert" className="text-[var(--red)]">{error || orgError}</p>}
        <Button variant="primary" type="submit" loading={loading} disabled={!name.trim()}>Criar organização</Button>
      </form>
    </AuthLayout>
  );
}
