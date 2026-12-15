import type { ApprovalStatus, DisplayStatus, LeadStage, OrgRole, Priority, TransactionStatus, TransactionType } from '@/types';

type Tone = 'neutral' | 'blue' | 'purple' | 'amber' | 'cyan' | 'green' | 'red' | 'orange' | 'pink';

/** Status padronizados: o mesmo rótulo e tom em todos os módulos, nos dois temas. */
export const STATUS: Record<DisplayStatus, { label: string; tone: Tone }> = {
  pendente: { label: 'Pendente', tone: 'amber' },
  em_andamento: { label: 'Em andamento', tone: 'blue' },
  concluido: { label: 'Concluído', tone: 'green' },
  atrasado: { label: 'Atrasado', tone: 'red' },
  pausado: { label: 'Pausado', tone: 'orange' },
  esperando_material: { label: 'Esperando material', tone: 'cyan' },
  esperando_retorno: { label: 'Esperando retorno', tone: 'purple' },
  em_aprovacao: { label: 'Em aprovação', tone: 'pink' },
  cancelado: { label: 'Cancelado', tone: 'neutral' }
};
export const WORK_STATUSES = ['pendente', 'em_andamento', 'esperando_material', 'esperando_retorno', 'em_aprovacao', 'pausado', 'concluido', 'cancelado'] as const;

export const PRIORITY: Record<Priority, string> = { baixa: 'Baixa', normal: 'Normal', alta: 'Alta', urgente: 'Urgente' };
export const ROLE: Record<OrgRole, string> = { owner: 'Sócio', admin: 'Funcionário (administrador)', manager: 'Funcionário (gestor)', collaborator: 'Funcionário', client: 'Cliente' };
export const ROLE_HINT: Record<OrgRole, string> = {
  owner: 'Vê e edita tudo e decide o acesso de cada pessoa',
  admin: 'Acesso definido pelos sócios, área por área',
  manager: 'Acesso definido pelos sócios, área por área',
  collaborator: 'Acesso definido pelos sócios, área por área',
  client: 'Vê os próprios projetos e aprova materiais'
};
export const LEAD_STAGE: Record<LeadStage, string> = { novo: 'Novo lead', primeiro_contato: 'Primeiro contato', reuniao: 'Reunião agendada', diagnostico: 'Diagnóstico', proposta: 'Proposta enviada', negociacao: 'Negociação', fechado: 'Contrato fechado', perdido: 'Perdido' };
export const TX_TYPE: Record<TransactionType, string> = { income: 'Receita', expense: 'Despesa', transfer_in: 'Entrada manual', transfer_out: 'Saída manual' };
export const CONTRACT: Record<import('@/utils/domain').ContractState, { label: string; tone: Tone }> = {
  sem_contrato: { label: 'Sem contrato', tone: 'neutral' }, pendente: { label: 'A enviar', tone: 'amber' }, enviado: { label: 'Aguardando assinatura', tone: 'blue' },
  assinado: { label: 'Assinado', tone: 'green' }, vencendo: { label: 'Vence em breve', tone: 'orange' }, vencido: { label: 'Vencido', tone: 'red' }, encerrado: { label: 'Encerrado', tone: 'neutral' }
};
export const TX_STATUS: Record<TransactionStatus, { label: string; tone: Tone }> = { pending: { label: 'Pendente', tone: 'amber' }, paid: { label: 'Pago', tone: 'green' }, cancelled: { label: 'Cancelado', tone: 'neutral' } };
/** Situação exibida (com "vencido" derivado do vencimento). Receita paga aparece como "Recebido". */
export const TX_STATE: Record<import('@/utils/domain').TxState, { label: string; tone: Tone }> = { pending: { label: 'A vencer', tone: 'amber' }, overdue: { label: 'Vencido', tone: 'red' }, paid: { label: 'Pago', tone: 'green' }, cancelled: { label: 'Cancelado', tone: 'neutral' } };
export const TX_TONE: Record<TransactionType, Tone> = { income: 'green', expense: 'red', transfer_in: 'cyan', transfer_out: 'orange' };
export const APPROVAL: Record<ApprovalStatus, { label: string; tone: Tone }> = { pending: { label: 'Em aprovação', tone: 'pink' }, approved: { label: 'Aprovado', tone: 'green' }, changes_requested: { label: 'Ajustes pedidos', tone: 'orange' } };
export const options = <T extends string>(map: Record<T, string | { label: string }>) =>
  (Object.entries(map) as Array<[T, string | { label: string }]>).map(([value, item]) => ({ value, label: typeof item === 'string' ? item : item.label }));
