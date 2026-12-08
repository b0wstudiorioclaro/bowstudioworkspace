import { Link } from 'react-router-dom';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { friendlyError, supabase } from '@/lib/supabase';
import { useRecords } from '@/hooks/useRecords';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/ui/Feedback';
import { PageHeader, Panel } from '@/components/ui/Layout';
import { cn, dateTime } from '@/utils/format';
import { today } from '@/utils/domain';
import type { AppNotification } from '@/types';

export default function NotificationsPage() {
  const { user } = useAuth();
  const { orgId } = useCurrentOrg();
  const notify = useToast();
  const list = useRecords<AppNotification>('notifications', { realtime: true, limit: 200 });
  const unread = list.rows.filter(item => !item.is_read);
  const markAll = async () => {
    const { error } = await supabase.from('notifications').update({ is_read: true }).eq('organization_id', orgId).eq('user_id', user?.id ?? '').eq('is_read', false);
    if (error) notify(friendlyError(error), { error: true }); else { notify('Tudo marcado como lido'); void list.reload(); }
  };
  const groups = [
    { title: 'Hoje', items: list.rows.filter(item => item.created_at.slice(0, 10) === today()) },
    { title: 'Anteriores', items: list.rows.filter(item => item.created_at.slice(0, 10) !== today()) }
  ].filter(group => group.items.length);

  return (
    <>
      <PageHeader title="Notificações" description="Briefings respondidos, demandas atribuídas e decisões de aprovação."
        actions={unread.length > 0 && <Button icon={<CheckCheck size={16} />} onClick={markAll}>Marcar tudo como lido</Button>} />
      {list.error && <div className="mb-4"><ErrorBanner message={list.error} onRetry={list.reload} /></div>}
      {list.loading ? <Skeleton /> : !groups.length ? <Panel><EmptyState icon={Bell} title="Nenhuma notificação" text="Quando algo precisar da sua atenção, aparece aqui." /></Panel> : groups.map(group => (
        <Panel key={group.title} title={group.title} className="mb-4">
          <ul className="grid">
            {group.items.map(item => (
              <li key={item.id} className="flex items-center gap-3 border-t border-[var(--line)] py-3 first:border-0">
                <span className={cn('size-2 shrink-0 rounded-full', item.is_read ? 'bg-transparent' : 'bg-[var(--brand)]')} aria-hidden />
                <div className="min-w-0 flex-1">
                  {item.link ? <Link to={item.link} className="font-bold text-[var(--ink)]" onClick={() => void list.update(item.id, { is_read: true })}>{item.title}</Link> : <strong>{item.title}</strong>}
                  <small className="block text-[var(--muted)]">{item.message} · {dateTime(item.created_at)}{!item.is_read && <span className="sr-only"> · não lida</span>}</small>
                </div>
                {!item.is_read && <Button variant="ghost" onClick={() => void list.update(item.id, { is_read: true })}>Marcar como lida</Button>}
                <Button variant="ghost" iconOnly label={`Excluir ${item.title}`} icon={<Trash2 size={16} />} onClick={() => void list.remove(item.id)} />
              </li>
            ))}
          </ul>
        </Panel>
      ))}
    </>
  );
}
