import { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { useServiceCatalog } from '@/features/clients/useServiceCatalog';
import { cn } from '@/utils/format';

/** Etiquetas coloridas dos serviços do cliente (padrão ou tags criadas em Configurações). */
export function ServiceTags({ services, max = 4 }: { services: string[]; max?: number }) {
  const { meta } = useServiceCatalog();
  if (!services.length) return <small className="text-[var(--muted)]">Sem serviços cadastrados</small>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {services.slice(0, max).map(service => { const item = meta(service); return <span key={service} className={`badge tone-${item.tone} !text-[12px]`}><item.icon size={12} aria-hidden />{item.label}</span>; })}
      {services.length > max && <span className="badge tone-neutral !text-[12px]">+{services.length - max}</span>}
    </span>
  );
}

/** Escolha dos serviços: categorias padrão e tags em botões liga/desliga, mais um campo para serviços extras. */
export function ServicePicker({ value, onChange }: { value: string[]; onChange: (value: string[]) => void }) {
  const { catalog, meta } = useServiceCatalog();
  const [extra, setExtra] = useState('');
  const has = (label: string) => value.some(item => meta(item).label === label);
  const toggle = (label: string) => onChange(has(label) ? value.filter(item => meta(item).label !== label) : [...value, label]);
  const custom = value.filter(item => !catalog.some(service => service.label === meta(item).label));
  const add = () => { const name = extra.trim(); if (name && !value.includes(name)) onChange([...value, name]); setExtra(''); };
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-[13px] font-bold text-[var(--muted)]">Serviços contratados</legend>
      <div className="flex flex-wrap gap-2">
        {catalog.map(service => {
          const on = has(service.label);
          return (
            <button key={service.label} type="button" aria-pressed={on} onClick={() => toggle(service.label)}
              className={cn(`badge tone-${service.tone} !min-h-9 !px-3 !text-[13px] transition-[box-shadow,opacity]`, on ? 'shadow-[inset_0_0_0_1.5px_var(--tone-fg)]' : 'opacity-60 grayscale-[.4] hover:opacity-100')}>
              {on ? <Check size={14} aria-hidden /> : <service.icon size={14} aria-hidden />}{service.label}
            </button>
          );
        })}
        {custom.map(item => (
          <button key={item} type="button" aria-pressed onClick={() => onChange(value.filter(entry => entry !== item))} className="badge tone-neutral !min-h-9 !px-3 !text-[13px] shadow-[inset_0_0_0_1.5px_var(--tone-fg)]" title="Remover">
            <Check size={14} aria-hidden />{item}
          </button>
        ))}
      </div>
      <div className="flex max-w-sm gap-2">
        <input className="control" aria-label="Outro serviço" placeholder="Outro serviço" value={extra} onChange={event => setExtra(event.target.value)}
          onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); add(); } }} />
        <button type="button" className="btn btn-icon" aria-label="Adicionar serviço" title="Adicionar serviço" disabled={!extra.trim()} onClick={add}><Plus size={16} /></button>
      </div>
    </fieldset>
  );
}
