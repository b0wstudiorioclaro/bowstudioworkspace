import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/utils/format';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
interface Props extends ButtonHTMLAttributes<HTMLButtonElement> { variant?: Variant; icon?: ReactNode; loading?: boolean; iconOnly?: boolean; label?: string }

export function Button({ variant = 'secondary', icon, loading = false, iconOnly = false, label, className, children, disabled, type = 'button', ...rest }: Props) {
  return (
    <button type={type} {...rest} disabled={disabled || loading} aria-busy={loading || undefined} aria-label={iconOnly ? label : rest['aria-label']} title={iconOnly ? label : rest.title}
      className={cn('btn', variant !== 'secondary' && `btn-${variant}`, iconOnly && 'btn-icon', className)}>
      {loading ? <Loader2 size={17} className="animate-spin" aria-hidden /> : icon}
      {!iconOnly && (children ?? label)}
    </button>
  );
}
