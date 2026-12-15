import { ArrowDownRight, ArrowUpRight, CircleAlert, CircleCheck, Hourglass, Play, RotateCcw } from 'lucide-react';
import { useTheme, type ThemePreference } from '@/contexts/ThemeContext';
import { COLOR_DEFAULTS, type ColorKey } from '@/utils/colors';
import { Button } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Layout';

const COLORS: Array<{ key: ColorKey; label: string; hint: string }> = [
  { key: 'brand', label: 'Cor principal', hint: 'Botões principais, destaques e item ativo do menu.' },
  { key: 'success', label: 'Positivo', hint: 'Receitas, pago, concluído, contrato assinado.' },
  { key: 'danger', label: 'Negativo', hint: 'Despesas, atrasado, vencido, erros.' },
  { key: 'warning', label: 'Atenção', hint: 'Pendente, aguardando pagamento, em aprovação.' },
  { key: 'info', label: 'Em andamento', hint: 'Trabalho em execução e itens informativos.' }
];

/** Tema e cores do sistema. Ficam salvos neste navegador. */
export function AppearanceSection() {
  const { preference, setPreference, colors, setColors } = useTheme();
  const value = (key: ColorKey) => colors[key] || COLOR_DEFAULTS[key];
  const custom = Object.keys(colors).length > 0;

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <span className="text-[13px] font-bold text-[var(--muted)]">Tema</span>
        <Segmented<ThemePreference> label="Tema" value={preference} onChange={setPreference} options={[{ value: 'system', label: 'Sistema' }, { value: 'light', label: 'Claro' }, { value: 'dark', label: 'Escuro' }]} />
      </div>

      <fieldset className="grid gap-3">
        <legend className="mb-1 text-[13px] font-bold text-[var(--muted)]">Cores</legend>
        <p className="max-w-xl text-[13px] text-[var(--muted)]">Cada cor tem um significado fixo em todas as telas. O sistema ajusta o tom automaticamente para manter a leitura no tema claro e no escuro.</p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {COLORS.map(item => (
            <li key={item.key}>
              <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface-1)] p-3 focus-within:outline-2 focus-within:outline-[var(--accent)]">
                <input type="color" value={value(item.key)} onChange={event => setColors({ ...colors, [item.key]: event.target.value })}
                  className="size-10 shrink-0 cursor-pointer rounded-xl border border-[var(--line-strong)] bg-transparent p-0.5" aria-describedby={`color-${item.key}`} />
                <span className="min-w-0"><strong className="block">{item.label}</strong><small id={`color-${item.key}`} className="text-[12px] text-[var(--muted)]">{item.hint}</small></span>
              </label>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-2">
          <Button icon={<RotateCcw size={15} />} disabled={!custom} onClick={() => setColors({})}>Restaurar cores padrão</Button>
        </div>
      </fieldset>

      <div className="grid gap-2" aria-label="Prévia">
        <span className="text-[13px] font-bold text-[var(--muted)]">Prévia</span>
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--line)] bg-[var(--surface-1)] p-4">
          <Button variant="primary">Botão principal</Button>
          <span className="badge tone-green"><ArrowUpRight size={13} aria-hidden />Receita</span>
          <span className="badge tone-red"><ArrowDownRight size={13} aria-hidden />Despesa</span>
          <span className="badge tone-green"><CircleCheck size={13} aria-hidden />Pago</span>
          <span className="badge tone-amber"><Hourglass size={13} aria-hidden />Pendente</span>
          <span className="badge tone-red"><CircleAlert size={13} aria-hidden />Atrasado</span>
          <span className="badge tone-blue"><Play size={13} aria-hidden />Em andamento</span>
        </div>
      </div>
      <small className="text-[var(--muted)]">As preferências de tema e cores ficam salvas neste navegador.</small>
    </div>
  );
}
