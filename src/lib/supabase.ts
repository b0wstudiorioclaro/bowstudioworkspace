import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createLocalClient, type LocalClient } from '@/lib/local/client';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

// Com as duas variáveis do Supabase, os dados ficam na nuvem (equipe compartilhada, RLS).
// Sem elas, o app usa o SQLite local deste navegador, com login admin/admin no primeiro acesso.
export const isSupabaseConfigured = Boolean(url && key && /^https:\/\/[\w-]+\.supabase\.co\/?$/.test(url) && !key.includes('xxxx'));
export const isLocalMode = !isSupabaseConfigured;

export const localClient: LocalClient | null = isLocalMode ? createLocalClient({ wasmUrl: `${import.meta.env.BASE_URL}sql-wasm.wasm` }) : null;

// O cliente local implementa a mesma interface usada pelas telas (from, rpc, auth, storage, channel).
export const supabase: SupabaseClient = localClient
  ? (localClient as unknown as SupabaseClient)
  : createClient(url!, key!, {
    auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'bow-auth' }
  });

// Endereço de retorno dos e-mails de autenticação: a raiz do app, sem o hash.
export const appUrl = () => `${window.location.origin}${window.location.pathname}`;

const CONTRACT_SQL = 'O banco ainda não tem os contratos por serviço. Rode a migração 20261221000100_contract_services.sql no SQL Editor do Supabase.';
const messages: Record<string, string> = {
  'Invalid login credentials': 'Usuário ou senha incorretos.',
  'Email not confirmed': 'Confirme seu e-mail pelo link que enviamos antes de entrar.',
  'User already registered': 'Este e-mail já tem conta. Entre com sua senha.',
  'Password should be at least 6 characters': 'A senha precisa ter pelo menos 8 caracteres.',
  'New password should be different from the old password.': 'A nova senha precisa ser diferente da anterior.',
  'email rate limit exceeded': 'O limite de envio de e-mails de confirmação foi atingido. Tente de novo em cerca de 1 hora ou avise o administrador.',
  'For security purposes, you can only request this after': 'Por segurança, aguarde alguns segundos antes de pedir de novo.',
  // O gatilho do banco recusa contas sem convite; pelo Google o Supabase devolve esta mensagem genérica.
  'Database error saving new user': 'Este e-mail não tem convite. Peça ao responsável pela organização um convite para o mesmo e-mail (com Google, o e-mail da conta escolhida).',
  'Cadastro disponível apenas por convite': 'Este e-mail não tem convite. Peça um convite ao responsável pela organização.',
  'provider is not enabled': 'O login com Google ainda não foi ativado no servidor. Use e-mail e senha por enquanto.',
  'access_denied': 'O login com Google foi cancelado.',
  // Coluna nova ainda sem a migração aplicada no Supabase.
  "Could not find the 'contract_status' column": 'O banco ainda não tem os campos de situação do contrato. Rode a migração 20261212000200_contract_status.sql no SQL Editor do Supabase.',
  "Could not find the table 'public.contracts'": 'Aplique a migração de contratos no banco do workspace para acessar os documentos.',
  "Could not find the table 'public.mind_": 'Aplique a migração de mapas mentais no banco do workspace para acessar os mapas.',
  "Could not find the 'offset_": 'O banco ainda não guarda a posição dos blocos. Rode a migração 20261220000100_mind_positions.sql no SQL Editor do Supabase.',
  "column of 'contracts' in the schema cache": CONTRACT_SQL,
  'column contracts.': CONTRACT_SQL,
  "Could not find the table 'public.partner_signatures'": CONTRACT_SQL,
  'Could not find the function public.save_partner_signature': CONTRACT_SQL,
  'Failed to fetch': 'Sem conexão com o servidor. Confira sua internet.',
  'JWT expired': 'Sua sessão expirou. Entre novamente.'
};

/** Converte erros do banco em mensagens claras em português. */
export function friendlyError(error: unknown): string {
  const raw = error instanceof Error ? error.message : typeof error === 'object' && error && 'message' in error ? String((error as { message: unknown }).message) : String(error ?? '');
  const code = typeof error === 'object' && error && 'code' in error ? String((error as { code: unknown }).code) : '';
  const lower = raw.toLowerCase();
  for (const [needle, text] of Object.entries(messages)) if (lower.includes(needle.toLowerCase())) return text;
  if (raw.includes('row-level security')) return 'Seu perfil não tem permissão para esta ação.';
  if (code === '23505' && !raw) return 'Já existe um registro com estes dados.';
  if (code === '23503' && !raw) return 'Este registro está vinculado a outro e não pode ser alterado assim.';
  return raw || 'Algo deu errado. Tente novamente.';
}
