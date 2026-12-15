const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
const integer = new Intl.NumberFormat('pt-BR');

export const money = (value: number | null | undefined) => currency.format(Number(value) || 0);
export const compactMoney = (value: number) => `R$ ${compact.format(value)}`;
export const number = (value: number | null | undefined) => value == null ? '—' : integer.format(value);
export const percent = (value: number | null) => value == null ? '—' : `${(value * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
export const date = (value: string | null | undefined) => value ? new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR') : '—';
export const dateTime = (value: string | null | undefined) => value ? new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || '?';
export const cn = (...values: Array<string | false | null | undefined>) => values.filter(Boolean).join(' ');
export const uid = () => crypto.randomUUID();
/** Lê valores digitados como 1.500,00, 1500,5 ou 1500.50. Vazio ou inválido vira NaN. */
export const parseMoney = (value: string | number | null | undefined) => {
  const raw = String(value ?? '').replace(/[R$\s]/g, '');
  if (!raw) return NaN;
  return Number(raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw);
};
