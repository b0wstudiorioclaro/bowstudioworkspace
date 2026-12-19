import { ChevronDown, CircleAlert, CircleCheck, CircleDashed, CirclePause, Hourglass, Package, Play, RotateCcw, XCircle, type LucideIcon } from 'lucide-react';
import { STATUS, WORK_STATUSES } from '@/utils/labels';
import type { DisplayStatus, WorkStatus } from '@/types';

// Cor sempre acompanhada de ícone e texto.
const ICON: Record<DisplayStatus, LucideIcon> = {
  pendente: CircleDashed, em_andamento: Play, concluido: CircleCheck, atrasado: CircleAlert, pausado: CirclePause,
  esperando_material: Package, esperando_retorno: RotateCcw, em_aprovacao: Hourglass, cancelado: XCircle
};

export function StatusBadge({ status }: { status: DisplayStatus }) {
  const { label, tone } = STATUS[status];
  const Icon = ICON[status];
  return <span className={`badge tone-${tone}`}><Icon size={13} aria-hidden />{label}</span>;
}

export function Badge({ tone = 'neutral', children }: { tone?: string; children: React.ReactNode }) {
  return <span className={`badge tone-${tone}`}>{children}</span>;
}

/**
 * Seletor de status que assume a cor do status escolhido (cor + ícone + texto).
 * O foco aparece como anel na própria cor do status, sem a borda laranja padrão.
 */
export function StatusSelect({ value, onChange, label }: { value: WorkStatus; onChange: (value: WorkStatus) => void; label: string }) {
  const { tone } = STATUS[value];
  const Icon = ICON[value];
  return (
    <span className={`status-select tone-${tone}`}>
      <Icon size={16} aria-hidden className="left-3" />
      <select aria-label={label} value={value} onChange={event => onChange(event.target.value as WorkStatus)}>
        {WORK_STATUSES.map(status => <option key={status} value={status}>{STATUS[status].label}</option>)}
      </select>
      <ChevronDown size={16} aria-hidden className="right-3" />
    </span>
  );
}
