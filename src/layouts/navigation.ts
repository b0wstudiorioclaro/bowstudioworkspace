import { BarChart3, Bell, Briefcase, CalendarDays, ClipboardList, Columns3, FileCheck2, FileSignature, FolderKanban, Image, LayoutGrid, ListTodo, Network, Settings, Target, Users, UsersRound, Wallet, type LucideIcon } from 'lucide-react';
import type { Area, Permissions } from '@/utils/permissions';

export interface NavItem { to: string; label: string; icon: LucideIcon; allowed: (can: Permissions) => boolean }
export interface NavGroup { label: string; items: NavItem[] }

const everyone = () => true;
/** Equipe com acesso à área (sócios sempre). */
const area = (key: Area) => (can: Permissions) => can.view(key);
/** Área da equipe ou cliente (que vê só o que é dele). */
const areaOrClient = (key: Area) => (can: Permissions) => can.client || can.view(key);

export const NAVIGATION: NavGroup[] = [
  { label: 'Workspace', items: [
    { to: '/', label: 'Visão geral', icon: LayoutGrid, allowed: everyone },
    { to: '/quadro', label: 'Quadro geral', icon: Columns3, allowed: area('demandas') },
    { to: '/clientes', label: 'Clientes', icon: Users, allowed: area('clientes') },
    { to: '/briefings', label: 'Briefings', icon: ClipboardList, allowed: area('briefings') },
    { to: '/projetos', label: 'Projetos', icon: FolderKanban, allowed: areaOrClient('demandas') },
    { to: '/mapa-mental', label: 'Mapa mental', icon: Network, allowed: area('demandas') },
    // Quem não tem a área ainda vê as demandas atribuídas a si.
    { to: '/demandas', label: 'Demandas', icon: ListTodo, allowed: everyone },
    { to: '/calendario', label: 'Calendário', icon: CalendarDays, allowed: area('agenda') },
    { to: '/aprovacoes', label: 'Aprovações', icon: FileCheck2, allowed: areaOrClient('demandas') }
  ] },
  { label: 'Operações', items: [
    { to: '/social', label: 'Social Media', icon: Image, allowed: area('social') },
    { to: '/trafego', label: 'Tráfego Pago', icon: Target, allowed: areaOrClient('trafego') },
    { to: '/propostas', label: 'Propostas', icon: FileCheck2, allowed: area('briefings') },
    { to: '/contratos', label: 'Contratos', icon: FileSignature, allowed: area('financeiro') },
    { to: '/crm', label: 'CRM Comercial', icon: Briefcase, allowed: area('crm') }
  ] },
  { label: 'Financeiro', items: [
    { to: '/financeiro', label: 'Financeiro', icon: Wallet, allowed: area('financeiro') },
    { to: '/relatorios', label: 'Relatórios', icon: BarChart3, allowed: area('financeiro') }
  ] },
  { label: 'Administração', items: [
    { to: '/equipe', label: 'Equipe', icon: UsersRound, allowed: area('equipe') },
    { to: '/notificacoes', label: 'Notificações', icon: Bell, allowed: everyone },
    { to: '/configuracoes', label: 'Configurações', icon: Settings, allowed: everyone }
  ] }
];

const RULES = new Map(NAVIGATION.flatMap(group => group.items).map(item => [item.to, item.allowed]));
// O cadastro continua acessível pelos vínculos de Clientes, com a mesma permissão.
RULES.set('/landing-pages', areaOrClient('landing'));
/** Mesma regra do menu, para proteger a rota (a autorização efetiva é a RLS). */
export const routeRule = (path: string) => RULES.get(path) ?? everyone;
