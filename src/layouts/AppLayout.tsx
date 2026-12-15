import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Skeleton } from '@/components/ui/Feedback';
import { Bell, LogOut, Menu, Moon, PanelLeftClose, PanelLeftOpen, Sun, X } from 'lucide-react';
import logo from '@/assets/logos/logotipo-bow.svg';
import symbol from '@/assets/logos/simbolo-bow.svg';
import { useAuth } from '@/contexts/AuthContext';
import { useOrg } from '@/contexts/OrgContext';
import { useTheme } from '@/contexts/ThemeContext';
import { supabase } from '@/lib/supabase';
import { ROLE } from '@/utils/labels';
import { cn } from '@/utils/format';
import { Avatar } from '@/components/ui/Layout';
import { Button } from '@/components/ui/Button';
import { AnimatedBackground } from '@/components/AnimatedBackground';
import { NAVIGATION } from '@/layouts/navigation';

const SIDEBAR_KEY = 'bow-sidebar';

export function AppLayout() {
  const { user, profile, signOut } = useAuth();
  const { current, memberships, can, select } = useOrg();
  const { resolved, setPreference } = useTheme();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  // Barra lateral recolhida (só ícones) no computador; a preferência fica neste navegador.
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(SIDEBAR_KEY) === 'collapsed');
  const toggleSidebar = () => setCollapsed(value => { localStorage.setItem(SIDEBAR_KEY, value ? 'expanded' : 'collapsed'); return !value; });
  const name = profile?.full_name || user?.email || 'Conta';

  useEffect(() => { setOpen(false); document.getElementById('page-title')?.focus({ preventScroll: true }); }, [location.pathname]);

  // Contagem de avisos não lidos, atualizada em tempo real.
  useEffect(() => {
    if (!user || !current) return;
    const load = async () => {
      const { count } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('organization_id', current.organization_id).eq('is_read', false);
      setUnread(count || 0);
    };
    void load();
    const channel = supabase.channel(`notifications:${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` }, () => { void load(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [user, current]);

  const toggleLabel = collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral';
  // drawer = menu do celular (sempre aberto, com botão de fechar); no computador, o botão recolhe ou expande.
  const sidebar = (compact: boolean, drawer = false) => (
    <nav aria-label="Navegação principal" className="flex h-full flex-col">
      <div className={cn('flex items-center gap-2', compact ? 'min-h-28 flex-col justify-center gap-3 px-2 pt-2' : 'min-h-20 justify-between pr-3 pl-6')}>
        <Link to="/" aria-label="BØW Studio, visão geral">{compact
          ? <img src={symbol} alt="BØW Studio" width={40} height={21} className="h-auto w-10 [[data-theme=light]_&]:invert" />
          : <img src={logo} alt="BØW Studio" width={112} height={39} className="h-auto w-28 [[data-theme=light]_&]:invert" />}</Link>
        {drawer
          ? <Button variant="ghost" iconOnly label="Fechar navegação" icon={<X size={18} />} onClick={() => setOpen(false)} />
          : <button type="button" className="icon-circle !size-10 shrink-0" aria-controls="menu-lateral" aria-expanded={!collapsed} aria-label={toggleLabel} title={toggleLabel} onClick={toggleSidebar}>
              {collapsed ? <PanelLeftOpen size={18} strokeWidth={1.75} aria-hidden /> : <PanelLeftClose size={18} strokeWidth={1.75} aria-hidden />}
            </button>}
      </div>
      {memberships.length > 1 && !compact && (
        <label className="mx-4 mb-2 block">
          <span className="sr-only">Organização</span>
          <select className="control" value={current?.organization_id} onChange={event => select(event.target.value)}>
            {memberships.map(item => <option key={item.organization_id} value={item.organization_id}>{item.organization?.name}</option>)}
          </select>
        </label>
      )}
      <div className={cn('nav-scroll flex-1 overflow-y-auto py-3', compact ? 'px-3' : 'px-4')}>
        {NAVIGATION.map(group => {
          const items = group.items.filter(item => item.allowed(can));
          if (!items.length) return null;
          return (
            <div key={group.label} className={compact ? 'mb-3 border-b border-[var(--line)] pb-3 last:border-0' : 'mb-6'}>
              <p className={cn('mb-2 px-3.5 text-[11px] font-bold tracking-[.08em] text-[var(--subtle)] uppercase', compact && 'sr-only')}>{group.label}</p>
              {items.map(item => (
                <NavLink key={item.to} to={item.to} end={item.to === '/'} title={compact ? item.label : undefined}
                  className={({ isActive }) => cn('nav-link relative my-1', compact && 'justify-center !px-0', isActive && 'active')}>
                  <item.icon size={19} strokeWidth={1.75} aria-hidden /><span className={compact ? 'sr-only' : 'flex-1'}>{item.label}</span>
                  {item.to === '/notificacoes' && unread > 0 && <span className={cn('rounded-full bg-[var(--brand)] px-1.5 text-[11px] font-bold text-[var(--on-brand)]', compact && 'absolute top-1 right-1')}>{unread}</span>}
                </NavLink>
              ))}
            </div>
          );
        })}
      </div>
      <div className={cn('pt-2 pb-5', compact ? 'px-3' : 'px-4')}>
        <button type="button" title={compact ? 'Sair' : undefined} className={cn('nav-link w-full', compact && 'justify-center !px-0')} onClick={() => void signOut()}><LogOut size={19} strokeWidth={1.75} aria-hidden /><span className={compact ? 'sr-only' : undefined}>Sair</span></button>
      </div>
    </nav>
  );

  return (
    <div className="min-h-dvh lg:p-4">
      <AnimatedBackground />
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-xl focus:bg-[var(--surface-3)] focus:p-3">Pular para o conteúdo</a>
      <div className={cn('app-frame min-h-dvh lg:grid lg:min-h-[calc(100dvh-32px)] lg:gap-4 lg:rounded-[32px] lg:p-3 lg:transition-[grid-template-columns] lg:duration-300 max-lg:rounded-none max-lg:border-0', collapsed ? 'lg:grid-cols-[84px_minmax(0,1fr)]' : 'lg:grid-cols-[264px_minmax(0,1fr)]')}>
        <aside id="menu-lateral" className="side-card sticky top-7 hidden h-[calc(100dvh-56px)] rounded-[26px] lg:block">{sidebar(collapsed)}</aside>
        {open && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <button type="button" aria-label="Fechar navegação" className="absolute inset-0 bg-[var(--scrim)]" onClick={() => setOpen(false)} />
            <aside className="side-card animate-rise absolute inset-y-2 left-2 w-[min(288px,86vw)] rounded-[26px]">{sidebar(false, true)}</aside>
          </div>
        )}
        <div className="min-w-0">
          <header className="sticky top-0 z-30 flex min-h-20 items-center justify-between gap-3 px-4 backdrop-blur-xl sm:px-6 lg:static lg:backdrop-blur-none">
            <div className="flex min-w-0 items-center gap-2">
              <Button iconOnly label="Abrir navegação" icon={<Menu size={20} />} className="lg:hidden" onClick={() => setOpen(true)} />
              <span className="truncate text-[13px] text-[var(--muted)]">{current?.organization?.name}</span>
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
              <button type="button" className="icon-circle" aria-label={resolved === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'} title={resolved === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
                onClick={() => setPreference(resolved === 'dark' ? 'light' : 'dark')}>
                {resolved === 'dark' ? <Sun size={18} strokeWidth={1.75} aria-hidden /> : <Moon size={18} strokeWidth={1.75} aria-hidden />}
              </button>
              <Link to="/notificacoes" className="icon-circle" aria-label={`Notificações${unread ? `, ${unread} não lidas` : ''}`}>
                <Bell size={18} strokeWidth={1.75} aria-hidden />{unread > 0 && <span className="absolute top-2.5 right-3 size-2 rounded-full bg-[var(--brand)] ring-2 ring-[var(--surface-1)]" />}
              </Link>
              <Link to="/perfil" aria-label={`Meu perfil, ${name}`} className="ml-1 flex min-w-0 items-center gap-3 rounded-full py-1 pr-1 pl-1 text-[var(--ink)] no-underline hover:bg-[var(--hover)] sm:pr-4">
                <Avatar name={name} src={profile?.avatar_url} size={44} />
                <span className="hidden min-w-0 sm:grid"><strong className="max-w-40 truncate text-[14px] font-medium">{name}</strong><small className="truncate text-[12px] text-[var(--muted)]">{current ? ROLE[current.role] : ''}</small></span>
              </Link>
            </div>
          </header>
          <main id="conteudo" className="w-full px-4 pt-2 pb-16 sm:px-6">
            {/* Troca de página: o menu e o topo ficam; só o conteúdo mostra o carregamento. */}
            <Suspense fallback={<div className="pt-6"><Skeleton rows={5} /></div>}><Outlet /></Suspense>
          </main>
        </div>
      </div>
    </div>
  );
}
