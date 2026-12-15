import { useId, useState } from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { Area, Bar, CartesianGrid, Cell, ComposedChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts';
import type { NameType, ValueType } from 'recharts/types/component/DefaultTooltipContent';
import { compactMoney, money } from '@/utils/format';
import { EmptyState } from '@/components/ui/Feedback';

interface Point { label: string; entradas: number; saidas: number; saldo: number }

// Cores das séries validadas para daltonismo e contraste (tokens --chart-in e --chart-out em index.css).
const SERIES = [
  { key: 'entradas', label: 'Entradas', color: 'var(--chart-in)' },
  { key: 'saidas', label: 'Saídas', color: 'var(--chart-out)' }
] as const;

/** Marcador da legenda e do tooltip: barra para entradas e saídas, linha para o saldo. */
function Swatch({ color, line = false }: { color: string; line?: boolean }) {
  return line
    ? <span aria-hidden className="inline-block h-0.5 w-3.5 shrink-0 rounded-full" style={{ background: color }} />
    : <span aria-hidden className="inline-block size-2.5 shrink-0 rounded-[3px]" style={{ background: color }} />;
}

function ChartTooltip({ active, payload, label }: TooltipContentProps<ValueType, NameType>) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload as Point;
  const result = point.entradas - point.saidas;
  const positive = result >= 0;
  return (
    <div className="grid min-w-60 gap-2.5 overflow-hidden rounded-2xl border border-[var(--outline)] bg-[var(--surface-3)] p-0 text-[13px] text-[var(--ink)] shadow-[var(--shadow-3)]">
      <div className="flex items-center justify-between gap-4 border-b border-[var(--line)] bg-[var(--surface-2)] px-3.5 py-2.5">
        <strong className="font-display text-[15px] font-medium">Semana {label}</strong>
        <span className={`badge ${positive ? 'tone-green' : 'tone-red'}`}>{positive ? <ArrowUpRight size={12} aria-hidden /> : <ArrowDownRight size={12} aria-hidden />}{result > 0 ? '+' : ''}{money(result)}</span>
      </div>
      <div className="grid gap-2 px-3.5 pb-3">
        {SERIES.map(series => (
          <span key={series.key} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-2 text-[var(--muted)]"><Swatch color={series.color} />{series.label}</span>
            <strong className="tabular-nums" style={{ color: series.color }}>{money(point[series.key])}</strong>
          </span>
        ))}
        <span className="flex items-center justify-between gap-4 border-t border-[var(--line)] pt-2">
          <span className="flex items-center gap-2 text-[var(--muted)]"><Swatch color="var(--ink)" line />Saldo acumulado</span>
          <strong className="tabular-nums">{money(point.saldo)}</strong>
        </span>
      </div>
    </div>
  );
}

/**
 * Entradas e saídas por semana (barras) com o saldo acumulado (linha) no mesmo eixo em reais.
 * Os totais do período ficam no topo e fazem o papel de legenda; a tabela acessível fica em "Ver dados".
 */
export function FinanceChart({ data, title }: { data: Point[]; title: string }) {
  const id = `fc${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  // Semana sob o mouse: as outras ficam esmaecidas para destacar a escolhida.
  const [hover, setHover] = useState<number | null>(null);
  if (!data.some(point => point.entradas || point.saidas)) return <EmptyState title="Sem movimentações no período" text="Os lançamentos pagos aparecem aqui por semana." />;
  const totalIn = data.reduce((sum, point) => sum + point.entradas, 0);
  const totalOut = data.reduce((sum, point) => sum + point.saidas, 0);
  const result = totalIn - totalOut;
  const negative = data.some(point => point.saldo < 0);
  const ResultIcon = result >= 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <figure className="grid gap-4">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:flex sm:flex-wrap sm:items-end">
        {SERIES.map(series => (
          <div key={series.key} className="grid gap-0.5">
            <dt className="flex items-center gap-2 text-[13px] text-[var(--muted)]"><Swatch color={series.color} />{series.label}</dt>
            <dd className="font-display text-[22px] font-semibold tabular-nums">{money(series.key === 'entradas' ? totalIn : totalOut)}</dd>
          </div>
        ))}
        <div className="col-span-2 grid gap-0.5 sm:ml-auto sm:text-right">
          <dt className="flex items-center gap-2 text-[13px] text-[var(--muted)] sm:justify-end"><Swatch color="var(--ink)" line />Resultado do período</dt>
          <dd className="flex items-center gap-1.5 font-display text-[22px] font-semibold tabular-nums sm:justify-end">
            <ResultIcon size={20} aria-hidden className={result >= 0 ? 'text-[var(--green)]' : 'text-[var(--red)]'} />
            <span>{result > 0 ? '+' : ''}{money(result)}</span>
            <span className="sr-only">{result >= 0 ? '(positivo)' : '(negativo)'}</span>
          </dd>
        </div>
      </dl>
      <div className="h-72" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 12, right: 4, left: 0, bottom: 0 }} barGap={3} barCategoryGap="26%"
            onMouseMove={state => { const index = state?.activeTooltipIndex; setHover(index == null ? null : Number(index)); }} onMouseLeave={() => setHover(null)}>
            <defs>
              {SERIES.map(series => (
                <linearGradient key={series.key} id={`${id}-${series.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={series.color} stopOpacity={1} />
                  <stop offset="100%" stopColor={series.color} stopOpacity={0.55} />
                </linearGradient>
              ))}
              <linearGradient id={`${id}-saldo`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--ink)" stopOpacity={0.14} />
                <stop offset="100%" stopColor="var(--ink)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--line)" strokeDasharray="3 5" vertical={false} />
            <XAxis dataKey="label" tick={{ fill: 'var(--muted)', fontSize: 12 }} axisLine={false} tickLine={false} tickMargin={8} />
            <YAxis tickFormatter={compactMoney} tick={{ fill: 'var(--muted)', fontSize: 12 }} axisLine={false} tickLine={false} width={64} />
            {negative && <ReferenceLine y={0} stroke="var(--line-strong)" />}
            <Tooltip content={props => <ChartTooltip {...props} />} cursor={{ fill: 'var(--accent)', fillOpacity: 0.08, radius: 14 }} animationDuration={160} />
            <Area dataKey="saldo" name="Saldo acumulado" type="monotone" stroke="var(--ink)" strokeWidth={2} fill={`url(#${id}-saldo)`}
              dot={{ r: 4, fill: 'var(--ink)', stroke: 'var(--surface-1)', strokeWidth: 2 }}
              activeDot={{ r: 6, fill: 'var(--ink)', stroke: 'var(--surface-1)', strokeWidth: 2 }} />
            {SERIES.map(series => (
              <Bar key={series.key} dataKey={series.key} name={series.label} fill={`url(#${id}-${series.key})`} radius={[6, 6, 0, 0]} maxBarSize={22} activeBar={{ stroke: series.color, strokeWidth: 2 }}>
                {data.map((point, index) => <Cell key={point.label} fillOpacity={hover == null || hover === index ? 1 : 0.3} style={{ transition: 'fill-opacity 160ms' }} />)}
              </Bar>
            ))}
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
