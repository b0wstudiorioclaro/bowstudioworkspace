import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts';
import type { NameType, ValueType } from 'recharts/types/component/DefaultTooltipContent';
import { useRecords } from '@/hooks/useRecords';
import { useLookups } from '@/hooks/useLookups';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/ui/Feedback';
import { PageHeader, Panel } from '@/components/ui/Layout';
import { compactMoney, money } from '@/utils/format';
import { downloadCsv } from '@/utils/csv';
import type { Transaction } from '@/types';

interface MonthPoint { mes: string; receitas: number; despesas: number; resultado: number }

/** Tooltip escuro do relatório: receitas em verde, despesas em vermelho e o resultado do mês. */
function ReportTooltip({ active, payload }: TooltipContentProps<ValueType, NameType>) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload as MonthPoint;
  const positive = point.resultado >= 0;
  return (
    <div className="grid min-w-52 gap-2 rounded-2xl border border-[var(--outline)] bg-[var(--surface-3)] px-3.5 py-3 text-[13px] text-[var(--ink)] shadow-[var(--shadow-3)]">
      <strong className="font-display text-[15px] font-medium capitalize">{point.mes.replace('.', '')}</strong>
      <span className="flex justify-between gap-4"><span className="muted">Receitas</span><strong className="tabular-nums" style={{ color: 'var(--chart-in)' }}>{money(point.receitas)}</strong></span>
      <span className="flex justify-between gap-4"><span className="muted">Despesas</span><strong className="tabular-nums" style={{ color: 'var(--chart-out)' }}>{money(point.despesas)}</strong></span>
      <span className="flex justify-between gap-4 border-t border-[var(--line)] pt-2"><span className="muted">Resultado</span><strong className="tabular-nums" style={{ color: positive ? 'var(--income)' : 'var(--expense)' }}>{money(point.resultado)}</strong></span>
    </div>
  );
}

/** Resultado do ano: receitas e despesas pagas por mês, por categoria e por cliente. */
export default function ReportsPage() {
  const lookups = useLookups();
  const transactions = useRecords<Transaction>('transactions', { match: { status: 'paid' }, limit: 10000 });
  const [year, setYear] = useState(() => String(new Date().getFullYear()));
  const paid = useMemo(() => transactions.rows.filter(row => (row.payment_date || row.due_date || '').startsWith(year)), [transactions.rows, year]);
  const income = (row: Transaction) => row.type === 'income' || row.type === 'transfer_in';
  const months = Array.from({ length: 12 }, (_, index) => {
    const key = `${year}-${String(index + 1).padStart(2, '0')}`;
    const rows = paid.filter(row => (row.payment_date || row.due_date || '').startsWith(key));
    const receitas = rows.filter(income).reduce((sum, row) => sum + Number(row.amount), 0);
    const despesas = rows.filter(row => !income(row)).reduce((sum, row) => sum + Number(row.amount), 0);
    return { mes: new Date(Number(year), index, 1).toLocaleDateString('pt-BR', { month: 'short' }), receitas, despesas, resultado: receitas - despesas };
  });
  const group = (key: (row: Transaction) => string, filter: (row: Transaction) => boolean) => Object.entries(paid.filter(filter).reduce<Record<string, number>>((acc, row) => { const name = key(row); acc[name] = (acc[name] || 0) + Number(row.amount); return acc; }, {})).sort((a, b) => b[1] - a[1]);
  const byCategory = group(row => row.category || 'Sem categoria', row => !income(row));
  const byClient = group(row => lookups.clientName(row.client_id), income);
  const total = months.reduce((sum, item) => ({ receitas: sum.receitas + item.receitas, despesas: sum.despesas + item.despesas }), { receitas: 0, despesas: 0 });

  return (
    <>
      <PageHeader title="Relatórios" description="Valores pagos no ano, pela data efetiva de pagamento."
        actions={<>
          <select className="control !w-auto" aria-label="Ano" value={year} onChange={event => setYear(event.target.value)}>{[0, 1, 2, 3].map(offset => String(new Date().getFullYear() - offset)).map(value => <option key={value}>{value}</option>)}</select>
          <Button icon={<Download size={16} />} onClick={() => downloadCsv(`resultado-${year}.csv`, [['Mês', 'Receitas', 'Despesas', 'Resultado'], ...months.map(item => [item.mes, item.receitas, item.despesas, item.resultado])])}>CSV</Button>
        </>} />
      {transactions.error && <div className="mb-4"><ErrorBanner message={transactions.error} onRetry={transactions.reload} /></div>}
      {transactions.loading ? <Skeleton rows={6} /> : !paid.length ? <Panel><EmptyState title={`Nenhum valor pago em ${year}`} /></Panel> : (
        <div className="grid gap-4">
          <Panel title={`Resultado de ${year}: ${money(total.receitas - total.despesas)}`}>
            <div className="h-72" role="img" aria-label={`Receitas ${money(total.receitas)} e despesas ${money(total.despesas)} em ${year}, por mês`}>
              <ResponsiveContainer><BarChart data={months}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="mes" tick={{ fill: 'var(--muted)', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={compactMoney} tick={{ fill: 'var(--muted)', fontSize: 12 }} axisLine={false} tickLine={false} width={72} />
                <Tooltip content={props => <ReportTooltip {...props} />} cursor={{ fill: 'var(--accent)', fillOpacity: 0.07, radius: 10 }} animationDuration={160} />
                <Bar dataKey="receitas" name="Receitas" fill="var(--chart-in)" radius={[6, 6, 0, 0]} maxBarSize={28} activeBar={{ fillOpacity: 0.85 }} /><Bar dataKey="despesas" name="Despesas" fill="var(--chart-out)" radius={[6, 6, 0, 0]} maxBarSize={28} activeBar={{ fillOpacity: 0.85 }} /></BarChart></ResponsiveContainer>
            </div>
          </Panel>
          <div className="grid gap-4 lg:grid-cols-2">
            {[['Despesas por categoria', byCategory], ['Receitas por cliente', byClient]].map(([title, list]) => (
              <Panel key={title as string} title={title as string}>
                <ul className="grid gap-2">{(list as Array<[string, number]>).slice(0, 10).map(([name, value]) => (
                  <li key={name} className="grid gap-1"><span className="flex justify-between gap-2"><span>{name}</span><strong className="tabular-nums">{money(value)}</strong></span>
                    <progress className="h-1.5 w-full accent-[var(--brand)]" max={(list as Array<[string, number]>)[0][1]} value={value} aria-hidden /></li>
                ))}</ul>
              </Panel>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
