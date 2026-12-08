import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { compactMoney, money } from '@/utils/format';
import { EmptyState } from '@/components/ui/Feedback';

interface Point { label: string; entradas: number; saidas: number; saldo: number }

/** Entradas × saídas × saldo acumulado, com tooltip em reais e tabela acessível. */
export function FinanceChart({ data, title }: { data: Point[]; title: string }) {
  if (!data.some(point => point.entradas || point.saidas)) return <EmptyState title="Sem movimentações no período" text="Os lançamentos pagos aparecem aqui por semana." />;
  return (
    <figure className="grid gap-3">
      <div className="h-72" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis dataKey="label" tick={{ fill: 'var(--muted)', fontSize: 12 }} axisLine={false} tickLine={false} />
            <YAxis tickFormatter={compactMoney} tick={{ fill: 'var(--muted)', fontSize: 12 }} axisLine={false} tickLine={false} width={72} />
            <Tooltip formatter={value => money(Number(value))} contentStyle={{ background: 'var(--surface-3)', border: '1px solid var(--line)', borderRadius: 12, color: 'var(--ink)' }} cursor={{ fill: 'var(--hover)' }} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="entradas" name="Entradas" fill="var(--brand)" radius={[6, 6, 0, 0]} />
            <Bar dataKey="saidas" name="Saídas" fill="var(--subtle)" radius={[6, 6, 0, 0]} />
            <Line dataKey="saldo" name="Saldo acumulado" stroke="var(--green)" strokeWidth={2} dot={false} type="monotone" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <details className="text-[13px]">
        <summary className="cursor-pointer font-bold text-[var(--accent)]">Ver dados do gráfico</summary>
        <table className="data-table mt-2"><caption className="sr-only">{title}</caption>
          <thead><tr><th scope="col">Semana</th><th scope="col">Entradas</th><th scope="col">Saídas</th><th scope="col">Saldo acumulado</th></tr></thead>
          <tbody>{data.map(point => <tr key={point.label}><td>{point.label}</td><td>{money(point.entradas)}</td><td>{money(point.saidas)}</td><td>{money(point.saldo)}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}
