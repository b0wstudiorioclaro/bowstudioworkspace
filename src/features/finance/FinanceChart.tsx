import { useId } from 'react';
import { Area, Bar, CartesianGrid, ComposedChart, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { compactMoney, money } from '@/utils/format';
import { EmptyState } from '@/components/ui/Feedback';

interface Point { label: string; entradas: number; saidas: number; saldo: number }

/** Entradas × saídas × saldo acumulado (área com gradiente), com tooltip em reais e tabela acessível. */
export function FinanceChart({ data, title }: { data: Point[]; title: string }) {
  const gradient = `saldo-${useId().replace(/:/g, '')}`;
  if (!data.some(point => point.entradas || point.saidas)) return <EmptyState title="Sem movimentações no período" text="Os lançamentos pagos aparecem aqui por semana." />;
  return (
    <figure className="grid gap-3">
      <div className="h-72" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
            <defs>
              <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.35} />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis dataKey="label" tick={{ fill: 'var(--muted)', fontSize: 12 }} axisLine={false} tickLine={false} />
            <YAxis tickFormatter={compactMoney} tick={{ fill: 'var(--muted)', fontSize: 12 }} axisLine={false} tickLine={false} width={72} />
            <Tooltip formatter={value => money(Number(value))}
              contentStyle={{ background: 'var(--surface-2)', border: '1px solid var(--outline)', borderRadius: 16, color: 'var(--ink)', boxShadow: 'var(--shadow-2)' }}
              cursor={{ stroke: 'var(--muted)', strokeDasharray: '4 4' }} />
            <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
            <Bar dataKey="entradas" name="Entradas" fill="var(--brand)" radius={[8, 8, 0, 0]} maxBarSize={22} />
            <Bar dataKey="saidas" name="Saídas" fill="var(--line-strong)" radius={[8, 8, 0, 0]} maxBarSize={22} />
            <Area dataKey="saldo" name="Saldo acumulado" stroke="var(--accent)" strokeWidth={2.5} fill={`url(#${gradient})`} type="monotone" dot={false}
              activeDot={{ r: 6, fill: 'var(--accent)', stroke: 'var(--surface-1)', strokeWidth: 3 }} />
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
