import type { AccessMap, Membership, OrgRole } from '@/types';

// Espelho das políticas de RLS, usado só para a interface. A autorização efetiva está no banco
// (supabase/migrations/20261211000100_access_by_area.sql).
//
// Sócio (owner): vê e edita tudo e decide o acesso de cada pessoa.
// Equipe (admin, manager, collaborator): o que vê e edita vem do mapa de acesso por área, definido pelos sócios.
// Cliente: só o próprio cliente, projetos, demandas e aprovações.

export type AccessLevel = 'none' | 'view' | 'edit';
export type Area = 'demandas' | 'clientes' | 'briefings' | 'agenda' | 'social' | 'trafego' | 'landing' | 'crm' | 'financeiro' | 'equipe';
export type { AccessMap };

export const AREAS: Array<{ key: Area; label: string; hint: string }> = [
  { key: 'demandas', label: 'Quadro e demandas', hint: 'Quadro geral, demandas, projetos, mapas mentais, entregáveis e aprovações' },
  { key: 'clientes', label: 'Clientes', hint: 'Cadastro de clientes' },
  { key: 'briefings', label: 'Briefings', hint: 'Links de briefing e respostas' },
  { key: 'agenda', label: 'Calendário', hint: 'Eventos e agenda do estúdio' },
  { key: 'social', label: 'Social Media', hint: 'Pauta editorial' },
  { key: 'trafego', label: 'Tráfego Pago', hint: 'Campanhas e resultados (custos ficam no Financeiro)' },
  { key: 'landing', label: 'Landing Pages', hint: 'Páginas publicadas e em produção' },
  { key: 'crm', label: 'CRM Comercial', hint: 'Leads, propostas e valores comerciais' },
  { key: 'financeiro', label: 'Financeiro e relatórios', hint: 'Caixa, contas, contratos, custos de mídia e relatórios' },
  { key: 'equipe', label: 'Equipe', hint: 'Cadastro das pessoas da equipe' }
];

export const ACCESS_LABEL: Record<AccessLevel, string> = { none: 'Sem acesso', view: 'Ver', edit: 'Ver e editar' };

/** Padrão para um funcionário novo: vê toda a operação, edita demandas, agenda e pauta; sem CRM e financeiro. */
export const DEFAULT_STAFF_ACCESS: Record<Area, AccessLevel> = {
  demandas: 'edit', clientes: 'view', briefings: 'view', agenda: 'edit', social: 'edit',
  trafego: 'view', landing: 'view', crm: 'none', financeiro: 'none', equipe: 'view'
};

const STAFF: OrgRole[] = ['owner', 'admin', 'manager', 'collaborator'];
const RANK: Record<AccessLevel, number> = { none: 0, view: 1, edit: 2 };

export function levelOf(member: Pick<Membership, 'role' | 'access'> | null, area: Area): AccessLevel {
  if (!member) return 'none';
  if (member.role === 'owner') return 'edit';
  if (member.role === 'client') return 'none';
  const value = member.access?.[area];
  return value === 'edit' || value === 'view' ? value : 'none';
}

export function permissionsFor(member: Pick<Membership, 'role' | 'access'> | null) {
  const role = member?.role;
  const staff = Boolean(role && STAFF.includes(role));
  const can = (area: Area, level: AccessLevel = 'view') => RANK[levelOf(member, area)] >= RANK[level];
  return {
    role,
    staff,
    owner: role === 'owner',
    client: role === 'client',
    /** Nível de acesso numa área. */
    level: (area: Area) => levelOf(member, area),
    view: (area: Area) => can(area, 'view'),
    edit: (area: Area) => can(area, 'edit'),
    // Atalhos usados pelas telas.
    manage: can('demandas', 'edit'),
    admin: role === 'owner' || role === 'admin',
    finance: can('financeiro', 'view'),
    editFinance: can('financeiro', 'edit'),
    crm: can('crm', 'view'),
    editClients: can('clientes', 'edit'),
    manageMembers: role === 'owner'
  };
}
export type Permissions = ReturnType<typeof permissionsFor>;
