import { BarChart3, Bell, Briefcase, CalendarDays, ClipboardList, Columns3, FileCheck2, FolderKanban, Globe, Image, LayoutGrid, ListTodo, Settings, Target, Users, UsersRound, Wallet, type LucideIcon } from 'lucide-react';
import type { Permissions } from '@/utils/permissions';

export interface NavItem { to: string; label: string; icon: LucideIcon; allowed: (can: Permissions) => boolean }
export interface NavGroup { label: string; items: NavItem[] }

const staff = (can: Permissions) => can.staff;
const everyone = () => true;

export const NAVIGATION: NavGroup[] = [
  { label: 'Workspace', items: [
    { to: '/', label: 'Visão geral', icon: LayoutGrid, allowed: everyone },
    { to: '/quadro', label: 'Quadro geral', icon: Columns3, allowed: staff },
    { to: '/clientes', label: 'Clientes', icon: Users, allowed: staff },
    { to: '/briefings', label: 'Briefings', icon: ClipboardList, allowed: staff },
    { to: '/projetos', label: 'Projetos', icon: FolderKanban, allowed: everyone },
    { to: '/demandas', label: 'Demandas', icon: ListTodo, allowed: everyone },
    { to: '/calendario', label: 'Calendário', icon: CalendarDays, allowed: staff },
    { to: '/aprovacoes', label: 'Aprovações', icon: FileCheck2, allowed: everyone }
  ] },
  { label: 'Operações', items: [
    { to: '/social', label: 'Social Media', icon: Image, allowed: staff },
    { to: '/trafego', label: 'Tráfego Pago', icon: Target, allowed: everyone },
    { to: '/landing-pages', label: 'Landing Pages', icon: Globe, allowed: everyone },
    { to: '/crm', label: 'CRM Comercial', icon: Briefcase, allowed: can => can.crm }
  ] },
  { label: 'Financeiro', items: [
    { to: '/financeiro', label: 'Financeiro', icon: Wallet, allowed: can => can.finance },
    { to: '/relatorios', label: 'Relatórios', icon: BarChart3, allowed: can => can.finance }
  ] },
  { label: 'Administração', items: [
    { to: '/equipe', label: 'Equipe', icon: UsersRound, allowed: staff },
    { to: '/notificacoes', label: 'Notificações', icon: Bell, allowed: everyone },
    { to: '/configuracoes', label: 'Configurações', icon: Settings, allowed: everyone }
  ] }
];
