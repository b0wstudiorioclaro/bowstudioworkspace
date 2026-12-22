export type OrgRole = 'owner' | 'admin' | 'manager' | 'collaborator' | 'client';
export type WorkStatus = 'pendente' | 'em_andamento' | 'concluido' | 'pausado' | 'esperando_material' | 'esperando_retorno' | 'em_aprovacao' | 'cancelado';
/** Status exibido: "atrasado" é derivado de prazo, horário e status. */
export type DisplayStatus = WorkStatus | 'atrasado';
export type Priority = 'baixa' | 'normal' | 'alta' | 'urgente';
export type TransactionType = 'income' | 'expense' | 'transfer_in' | 'transfer_out';
export type TransactionStatus = 'pending' | 'paid' | 'cancelled';
export type LeadStage = 'novo' | 'primeiro_contato' | 'reuniao' | 'diagnostico' | 'proposta' | 'negociacao' | 'fechado' | 'perdido';
export type ApprovalStatus = 'pending' | 'approved' | 'changes_requested';

/** Acesso por área definido pelos sócios (espelha organization_members.access). */
export type AccessMap = Partial<Record<'demandas' | 'clientes' | 'briefings' | 'agenda' | 'social' | 'trafego' | 'landing' | 'crm' | 'financeiro' | 'equipe', 'none' | 'view' | 'edit'>>;

interface Row { id: string; organization_id: string; created_at: string; updated_at?: string }

export interface Organization { id: string; name: string; slug: string | null; logo_url: string | null; settings: Record<string, unknown>; created_at: string }
export interface Membership { id: string; organization_id: string; user_id: string; role: OrgRole; status: 'active' | 'invited' | 'disabled'; can_view_finance: boolean; client_id: string | null; access: AccessMap; organization?: Organization }
export interface Profile { id: string; full_name: string; avatar_url: string | null }
export interface Invitation extends Row { email: string; role: OrgRole; client_id: string | null; can_view_finance: boolean; access: AccessMap; token: string; expires_at: string; accepted_at: string | null }
export interface TeamMember extends Row { user_id: string | null; name: string; role_title: string | null; skills: string | null; photo_url: string | null; archived_at: string | null }
export interface Client extends Row { name: string; company: string | null; email: string | null; phone: string | null; status: 'ativo' | 'pausado' | 'encerrado'; category: 'servico' | 'projeto'; services: string[]; start_date: string | null; logo_url: string | null; notes: string | null; archived_at: string | null }
/** Assinatura que o sócio deixa pronta no perfil. */
export interface PartnerSignature extends Row { user_id: string; legal_name: string; tax_id: string; signature: string | null; authorized_at: string | null }
/** Cópia da assinatura do sócio guardada na versão enviada do contrato. */
export interface ContractPartner { name: string; tax_id: string; signature: string; at: string }
export type ContractStatus = 'pendente' | 'enviado' | 'assinado' | 'encerrado';
export interface ContractText {
  id: string; title: string; company_name: string; client_name: string; contract_value: number;
  payment_method: string; body: string; expires_at: string | null; attachment_name: string | null;
  attachment_data?: string | null; kind?: 'projeto' | 'servico' | null; service?: string | null;
  details?: import('@/features/contracts/templates').ContractDetails; partners?: ContractPartner[];
}
export interface Signature {
  signed_at: string | null; signer_name: string | null; signer_email: string | null; signature: string | null;
}
export type ContractAction = 'send' | 'revoke' | 'register' | 'close' | 'onboard';
export interface Contract extends Row, ContractText, Signature {
  client_id: string | null; updated_at: string; contract_status: ContractStatus; link_until: string | null;
  service: string | null; project_id: string | null; details: import('@/features/contracts/templates').ContractDetails;
  history: { kind: ContractAction | 'sign' | 'view'; at: string }[];
}
export interface MindMap extends Row { title: string; project_id: string | null }
export type NodeColor = 'neutral' | 'blue' | 'purple' | 'orange' | 'pink' | 'green';
export interface MindNode extends Row {
  map_id: string; parent_id: string | null; title: string; note: string; color: NodeColor;
  /** Distância do centro do tópico pai, quando o bloco foi posicionado à mão. */
  offset_x?: number | null; offset_y?: number | null;
}
export interface ClientContract { client_id: string; organization_id: string; contract_value: number | null; payment_method: string | null; tax_id: string | null; contact_name: string | null; contract_url: string | null; contract_file_path?: string | null; contract_status?: ContractStatus | null; signed_at?: string | null; expires_at?: string | null }
export type ProjectLinkKind = 'materiais' | 'visualizacao';
export interface ProjectLink { kind: ProjectLinkKind; label: string; url: string }
export interface Project extends Row { project_url?: string | null; materials_url?: string | null; links?: ProjectLink[] | null; photo_url?: string | null; client_id: string | null; name: string; description: string | null; category: string | null; status: WorkStatus; priority: Priority; start_date: string | null; deadline: string | null; archived_at: string | null }
export interface Deliverable extends Row { project_id: string; title: string; status: WorkStatus; due_date: string | null; position: number }
export interface ChecklistItem { id: string; title: string; done: boolean }
export interface Editorial { type?: string; stage?: string; copy?: string; scheduled_at?: string; published_at?: string }
export interface Task extends Row { mind_node_id?: string | null; client_id: string | null; project_id: string | null; deliverable_id: string | null; briefing_id: string | null; assigned_to: string | null; title: string; description: string | null; category: string | null; status: WorkStatus; priority: Priority; deadline: string | null; deadline_time: string | null; checklist: ChecklistItem[]; editorial: Editorial | null; reference_url: string | null; completed_at: string | null; archived_at: string | null }
export interface CalendarEvent extends Row { client_id: string | null; title: string; event_date: string; event_time: string | null; notes: string | null }
export interface Lead extends Row { company: string; contact: string | null; service: string | null; stage: LeadStage; value: number | null; owner_id: string | null; next_contact: string | null; notes: string | null; client_id: string | null; archived_at: string | null }
export interface Campaign extends Row { client_id: string | null; name: string; platform: string | null; status: 'ativa' | 'pausada' | 'encerrada' | 'planejada'; start_date: string | null; end_date: string | null; impressions: number | null; clicks: number | null; leads: number | null; conversions: number | null; archived_at: string | null }
export interface CampaignCost { campaign_id: string; organization_id: string; budget: number | null; investment: number | null }
export interface LandingPage extends Row { client_id: string | null; project_id: string | null; name: string; url: string | null; status: WorkStatus; published_at: string | null; notes: string | null }
export interface Briefing extends Row { client_id: string | null; project_id: string | null; client_name: string; title: string; types: BriefingType[]; token: string; message: string | null; expires_at: string | null; sent_at: string; responded_at: string | null; reviewed_at: string | null; closed_at: string | null }
export type BriefingType = 'landing' | 'social' | 'traffic' | 'identity';
export interface BriefingResponse { id: string; briefing_id: string; organization_id: string; answers: Record<string, Record<string, string>>; respondent_name: string | null; respondent_email: string | null; submitted_at: string }
export interface Approval extends Row { client_id: string | null; project_id: string | null; task_id: string | null; title: string; description: string | null; link_url: string | null; status: ApprovalStatus; requested_by: string | null; decided_at: string | null; decision_comment: string | null }
export interface Transaction extends Row { client_id: string | null; project_id: string | null; partner_id: string | null; description: string; type: TransactionType; amount: number; category: string | null; status: TransactionStatus; due_date: string | null; payment_date: string | null; method: string | null; invoice_ref: string | null }
export interface AppNotification { id: string; organization_id: string; user_id: string; title: string; message: string | null; link: string | null; is_read: boolean; created_at: string }
export interface AuditLog { id: number; organization_id: string; user_id: string | null; action: string; entity_type: string; entity_id: string | null; summary: string | null; created_at: string }
export interface ClientFile extends Row { client_id: string; name: string; kind: 'link' | 'file'; url: string | null; file_path: string | null; mime_type: string | null; size_bytes: number | null; notes: string | null; created_by: string | null }
export interface FinanceSettings { organization_id: string; pix_key: string | null; receiver_name: string | null; invoice_notes: string | null }
