import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, CircleAlert, CircleCheck, Clock } from 'lucide-react';
import { PartnerDetail } from '@/features/finance/PartnerDetail';
import { supabase } from '@/lib/supabase';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useProfileAvatars } from '@/hooks/useProfileAvatars';
import { Avatar, Panel } from '@/components/ui/Layout';
import { EmptyState } from '@/components/ui/Feedback';
import { partnerDraws } from '@/utils/domain';
import { date, money } from '@/utils/format';
import type { TeamMember, Transaction } from '@/types';

/**
 * Pró-labore de cada sócio no mês: quanto já recebeu, quanto falta pagar e o que ficou em atraso.
 * Sócios = integrantes da equipe ligados a uma conta com papel de sócio, mais quem já tem pró-labore lançado.
 */
export function PartnersPanel({ rows, team, from, to, monthLabel }: { rows: Transaction[]; team: TeamMember[]; from: string; to: string; monthLabel: string }) {
  const { avatars } = useProfileAvatars();
  const [owners, setOwners] = useState<string[]>([]);
  const { orgId } = useCurrentOrg();
  useEffect(() => {
    void supabase.from('organization_members').select('user_id, role').eq('organization_id', orgId).eq('role', 'owner')
      .then(({ data }) => setOwners(((data as Array<{ user_id: string }> | null) || []).map(item => item.user_id)));
  }, [orgId]);

  const partners = useMemo(() => team.filter(member => member.user_id && owners.includes(member.user_id)).map(member => member.id), [team, owners]);
  const draws = useMemo(() => partnerDraws(rows, partners, from, to), [rows, partners, from, to]);
  const byId = new Map(team.map(member => [member.id, member]));
  const paid = draws.reduce((sum, item) => sum + item.paid, 0);
  const open = draws.reduce((sum, item) => sum + item.pending + item.overdue, 0);
  const [selected, setSelected] = useState<{ id: string | null; name: string } | null>(null);

  return (
    <Panel title="Pró-labore dos sócios" className="mb-4"
      actions={draws.length > 0 && <p className="text-[13px] text-[var(--muted)] tabular-nums">Pago em {monthLabel}: <strong className="text-[var(--ink)]">{money(paid)}</strong> · Falta pagar: <strong className="text-[var(--ink)]">{money(open)}</strong></p>}>
      {!draws.length
        ? <EmptyState title="Nenhum sócio com pró-labore" text="Lance o pró-labore como despesa na categoria Pró-labore e escolha o sócio. Sócios com conta aparecem aqui automaticamente." />
        : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-3">
            {draws.map(item => {
              const member = item.id ? byId.get(item.id) : undefined;
              const name = member?.name || (item.id ? 'Integrante removido' : 'Sem sócio definido');
              const due = item.paid + item.pending + item.overdue;
              const share = due ? Math.round((item.paid / due) * 100) : 0;
              return (
                <li key={item.id || 'sem-socio'}>
                  <button type="button" onClick={() => setSelected({ id: item.id, name })} aria-label={`Ver o pró-labore de ${name} em detalhe`}
                    className="group grid h-full w-full gap-3 rounded-2xl border border-[var(--outline)] bg-[var(--surface-1)] p-4 text-left transition-colors hover:border-[var(--line-strong)] hover:bg-[var(--surface-2)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand)]">
                  <div className="flex items-center gap-3">
                    <Avatar name={name} src={(member?.user_id && avatars[member.user_id]) || member?.photo_url} size={40} />
                    <div className="min-w-0 flex-1"><strong className="block truncate">{name}</strong><small className="text-[12px] text-[var(--muted)]">{item.lastPayment ? `Último pagamento em ${date(item.lastPayment)}` : 'Sem pagamentos registrados'}</small></div>
                    <ChevronRight size={18} aria-hidden className="shrink-0 text-[var(--muted)] transition-transform group-hover:translate-x-0.5" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div><span className="flex items-center gap-1.5 text-[12px] text-[var(--muted)]"><CircleCheck size={13} className="text-[var(--green)]" aria-hidden />Recebido no mês</span><strong className="font-display text-[20px] font-semibold tabular-nums">{money(item.paid)}</strong></div>
                    <div><span className="flex items-center gap-1.5 text-[12px] text-[var(--muted)]"><Clock size={13} className="text-[var(--amber)]" aria-hidden />Falta pagar</span><strong className="font-display text-[20px] font-semibold tabular-nums">{money(item.pending)}</strong></div>
                  </div>
                  {due > 0 && (
                    <div className="grid gap-1">
                      <div className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-2)]" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={share} aria-label={`${name}: ${share}% do pró-labore do mês pago`}>
                        <div className="h-full rounded-full bg-[var(--green)]" style={{ width: `${share}%` }} />
                      </div>
                      <small className="text-[12px] text-[var(--muted)] tabular-nums">{share}% de {money(due)} pago</small>
                    </div>
                  )}
                  {item.overdue > 0 && <p className="flex items-center gap-1.5 text-[13px] font-bold text-[var(--red)]"><CircleAlert size={14} aria-hidden />{money(item.overdue)} em atraso de meses anteriores</p>}
                  <small className="border-t border-[var(--line)] pt-2 text-[12px] text-[var(--muted)] tabular-nums">Recebido em {from.slice(0, 4)}: <strong className="text-[var(--ink)]">{money(item.yearPaid)}</strong></small>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      {selected && <PartnerDetail key={selected.id || 'sem-socio'} open onClose={() => setSelected(null)} partnerId={selected.id} name={selected.name} rows={rows} initialYear={from.slice(0, 4)} />}
    </Panel>
  );
}
