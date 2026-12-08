import { CircleAlert, CircleCheck, CircleDashed, CirclePause, Hourglass, Package, Play, RotateCcw, XCircle, type LucideIcon } from 'lucide-react';
import { STATUS } from '@/utils/labels';
import type { DisplayStatus } from '@/types';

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
