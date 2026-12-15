import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Clock } from 'lucide-react';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/StatusBadge';
import { EmptyState } from '@/components/ui/Feedback';
import { PRO_LABORE, txState } from '@/utils/domain';
import { TX_STATE } from '@/utils/labels';
import { date, money } from '@/utils/format';
import type { Transaction } from '@/types';

const paidOn = (row: Transaction) => row.payment_date || row.due_date || '';
const sum = (rows: Transaction[]) => rows.reduce((total, row) => total + Number(row.amount), 0);

/** Pró-labore de um sócio: quanto já recebeu, quanto falta e cada lançamento, mês a mês. */
export function PartnerDetail({ open, onClose, partnerId, name, rows, initialYear }: {
  open: boolean; onClose: () => void; partnerId: string | null; name: string; rows: Transaction[]; initialYear: string;
}) {
  const [year, setYear] = useState(initialYear);
  const mine = useMemo(() => rows.filter(row => row.type === 'expense' && row.status !== 'cancelled'
    && (row.category === PRO_LABORE || Boolean(row.partner_id)) && (row.partner_id || null) === partnerId), [rows, partnerId]);
  const ofYear = mine.filter(row => (row.status === 'paid' ? paidOn(row) : row.due_date || '').startsWith(year));
  const paid = ofYear.filter(row => row.status === 'paid');
  const pending = ofYear.filter(row => row.status === 'pending');
  const overdue = pending.filter(row => txState(row) === 'overdue');
  const allPaid = sum(mine.filter(row => row.status === 'paid'));

  const months = Array.from({ length: 12 }, (_, index) => {
    const key = `${year}-${String(index + 1).padStart(2, '0')}`;
    return {
      key, label: new Date(Number(year), index, 15).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''),
      paid: sum(paid.filter(row => paidOn(row).startsWith(key))),
      pending: sum(pending.filter(row => (row.due_date || '').startsWith(key)))
    };
  });
  const peak = Math.max(1, ...months.map(item => item.paid + item.pending));
  const list = [...ofYear].sort((a, b) => (b.status === 'paid' ? paidOn(b) : b.due_date || '').localeCompare(a.status === 'paid' ? paidOn(a) : a.due_date || ''));

  return (
    <Dialog open={open} onClose={onClose} wide title={`Pró-labore de ${name}`} description="Pagamentos confirmados pela data efetiva e valores ainda pendentes pelo vencimento.">
      <div className="grid gap-5">
        <div className="flex items-center justify-between gap-3">
          <Button iconOnly label="Ano anterior" icon={<ChevronLeft size={16} />} onClick={() => setYear(String(Number(year) - 1))} />
          <strong className="font-display text-[20px] font-medium tabular-nums">{year}</strong>
          <Button iconOnly label="Próximo ano" icon={<ChevronRight size={16} />} onClick={() => setYear(String(Number(year) + 1))} />
        </div>

        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: `Recebido em ${year}`, value: sum(paid), icon: CircleCheck, color: 'var(--green)' },
            { label: 'Falta pagar', value: sum(pending) - sum(overdue), icon: Clock, color: 'var(--amber)' },
            { label: 'Em atraso', value: sum(overdue), icon: CircleAlert, color: 'var(--red)' },
            { label: 'Recebido desde o início', value: allPaid, icon: CircleCheck, color: 'var(--muted)' }
          ].map(item => (
            <div key={item.label} className="rounded-2xl border border-[var(--outline)] bg-[var(--surface-1)] p-3">
              <dt className="flex items-center gap-1.5 text-[12px] text-[var(--muted)]"><item.icon size={13} style={{ color: item.color }} aria-hidden />{item.label}</dt>
              <dd className="font-display text-[clamp(16px,4vw,20px)] font-semibold tabular-nums">{money(item.value)}</dd>
            </div>
          ))}
        </dl>

        <section aria-label={`Pró-labore por mês em ${year}`}>
          <h3 className="mb-2 font-display text-[15px] font-medium">Mês a mês</h3>
          <ol className="grid grid-cols-6 gap-2 sm:grid-cols-12">
            {months.map(item => (
              <li key={item.key} className="grid gap-1 text-center" title={`${item.label}: pago ${money(item.paid)}${item.pending ? `, pendente ${money(item.pending)}` : ''}`}>
                <div className="flex h-20 flex-col justify-end overflow-hidden rounded-lg bg-[var(--surface-2)]" aria-hidden>
                  {item.pending > 0 && <div className="bg-[var(--amber)]/60" style={{ height: `${(item.pending / peak) * 100}%` }} />}
                  {item.paid > 0 && <div className="bg-[var(--green)]" style={{ height: `${(item.paid / peak) * 100}%` }} />}
                </div>
                <span className="text-[11px] capitalize text-[var(--muted)]">{item.label}</span>
                <span className="sr-only">Pago {money(item.paid)}, pendente {money(item.pending)}</span>
              </li>
            ))}
          </ol>
          <p className="mt-2 flex flex-wrap gap-4 text-[12px] text-[var(--muted)]">
            <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-[3px] bg-[var(--green)]" />Pago</span>
            <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-[3px] bg-[var(--amber)]/60" />Pendente</span>
          </p>
        </section>

        <section>
          <h3 className="mb-2 font-display text-[15px] font-medium">Lançamentos de {year}</h3>
          {!list.length ? <EmptyState title={`Nenhum pró-labore em ${year}`} /> : (
            <ul className="grid divide-y divide-[var(--line)] rounded-2xl border border-[var(--outline)] bg-[var(--surface-1)]">
              {list.map(row => {
                const state = TX_STATE[txState(row)];
                return (
                  <li key={row.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
                    <div className="min-w-0">
                      <strong className="block truncate text-[14px]">{row.description}</strong>
                      <small className="text-[12px] text-[var(--muted)]">{row.status === 'paid' ? `Pago em ${date(paidOn(row))}` : `Vence em ${date(row.due_date)}`}</small>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge tone={state.tone}>{state.label}</Badge>
                      <strong className="font-display text-[16px] tabular-nums">{money(Number(row.amount))}</strong>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </Dialog>
  );
}
