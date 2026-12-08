import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Bell, LogOut, Menu, Moon, Sun, X } from 'lucide-react';
import logo from '@/assets/logos/logotipo-bow.svg';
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

export function AppLayout() {
  const { user, profile, signOut } = useAuth();
  const { current, memberships, can, select } = useOrg();
  const { resolved, setPreference } = useTheme();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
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

  const sidebar = (
    <nav aria-label="Navegação principal" className="flex h-full flex-col">
      <div className="flex min-h-16 items-center justify-between gap-2 border-b border-[var(--line)] px-4">
        <Link to="/" aria-label="BØW Studio, visão geral"><img src={logo} alt="BØW Studio" width={112} height={39} className="h-auto w-28 [[data-theme=light]_&]:invert" /></Link>
        <Button variant="ghost" iconOnly label="Fechar navegação" icon={<X size={18} />} className="lg:hidden" onClick={() => setOpen(false)} />
      </div>
      {memberships.length > 1 && (
        <label className="mx-3 mt-3 block">
          <span className="sr-only">Organização</span>
          <select className="control" value={current?.organization_id} onChange={event => select(event.target.value)}>
            {memberships.map(item => <option key={item.organization_id} value={item.organization_id}>{item.organization?.name}</option>)}
          </select>
        </label>
      )}
      <div className="flex-1 overflow-y-auto px-3 py-4">
        {NAVIGATION.map(group => {
          const items = group.items.filter(item => item.allowed(can));
          if (!items.length) return null;
          return (
            <div key={group.label} className="mb-5">
              <p className="mb-1 px-2.5 text-[12px] font-bold text-[var(--subtle)]">{group.label}</p>
              {items.map(item => (
                <NavLink key={item.to} to={item.to} end={item.to === '/'} className={({ isActive }) => cn('nav-link my-0.5', isActive && 'active')}>
                  <item.icon size={17} aria-hidden /><span className="flex-1">{item.label}</span>
                  {item.to === '/notificacoes' && unread > 0 && <span className="text-[12px] font-bold text-[var(--accent)]">{unread}</span>}
                </NavLink>
              ))}
            </div>
          );
        })}
      </div>
      <div className="flex items-center gap-2 border-t border-[var(--line)] p-3">
        <Link to="/perfil" className="flex min-w-0 flex-1 items-center gap-2 rounded-xl p-1 text-[var(--ink)] no-underline hover:bg-[var(--hover)]">
          <Avatar name={name} src={profile?.avatar_url} size={32} />
          <span className="grid min-w-0"><strong className="truncate text-[13px]">{name}</strong><small className="truncate text-[12px] text-[var(--muted)]">{current ? ROLE[current.role] : ''}</small></span>
        </Link>
        <Button variant="ghost" iconOnly label="Sair" icon={<LogOut size={17} />} onClick={() => void signOut()} />
      </div>
    </nav>
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <AnimatedBackground />
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-xl focus:bg-[var(--surface-3)] focus:p-3">Pular para o conteúdo</a>
      <aside className="glass sticky top-0 hidden h-dvh border-y-0 border-l-0 lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Fechar navegação" className="absolute inset-0 bg-[var(--scrim)]" onClick={() => setOpen(false)} />
          <aside className="animate-rise absolute inset-y-0 left-0 w-[min(280px,86vw)] bg-[var(--surface-3)]">{sidebar}</aside>
        </div>
      )}
      <div className="min-w-0">
        <header className="glass sticky top-0 z-30 flex min-h-16 items-center justify-between gap-3 border-x-0 border-t-0 px-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-2">
            <Button variant="ghost" iconOnly label="Abrir navegação" icon={<Menu size={20} />} className="lg:hidden" onClick={() => setOpen(true)} />
            <strong className="truncate">{current?.organization?.name}</strong>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" iconOnly label={resolved === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'} icon={resolved === 'dark' ? <Sun size={18} /> : <Moon size={18} />} onClick={() => setPreference(resolved === 'dark' ? 'light' : 'dark')} />
            <Link to="/notificacoes" className="btn btn-ghost btn-icon relative" aria-label={`Notificações${unread ? `, ${unread} não lidas` : ''}`}>
              <Bell size={18} aria-hidden />{unread > 0 && <span className="absolute top-2 right-2 size-2 rounded-full bg-[var(--brand)]" />}
            </Link>
          </div>
        </header>
        <main id="conteudo" className="mx-auto w-full max-w-[1600px] px-4 pt-6 pb-16 sm:px-8 sm:pt-8"><Outlet /></main>
      </div>
    </div>
  );
}
