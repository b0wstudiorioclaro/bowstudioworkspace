import { ACCESS_LABEL, AREAS, type AccessLevel, type AccessMap } from '@/utils/permissions';

const LEVELS: AccessLevel[] = ['none', 'view', 'edit'];

/** Grade de acesso por área: para cada área, Sem acesso / Ver / Ver e editar. */
export function AccessEditor({ value, onChange, disabled, name }: { value: AccessMap; onChange: (value: AccessMap) => void; disabled?: boolean; name: string }) {
  return (
    <fieldset className="grid gap-1" disabled={disabled}>
      <legend className="mb-2 text-[13px] font-bold text-[var(--muted)]">O que {name} vê e edita</legend>
      {AREAS.map(area => {
        const current = value[area.key] ?? 'none';
        return (
          <div key={area.key} className="grid items-center gap-2 border-t border-[var(--line)] py-2.5 first-of-type:border-0 sm:grid-cols-[minmax(0,1fr)_auto]">
            <span className="min-w-0"><strong className="text-[14px] font-medium">{area.label}</strong><small className="block text-[12px] text-[var(--muted)]">{area.hint}</small></span>
            <div role="radiogroup" aria-label={`Acesso a ${area.label}`} className="inline-flex flex-wrap gap-1.5">
              {LEVELS.map(level => (
                <button key={level} type="button" role="radio" aria-checked={current === level} aria-pressed={current === level} className="pill !min-h-9 !px-3"
                  onClick={() => onChange({ ...value, [area.key]: level })}>{ACCESS_LABEL[level]}</button>
              ))}
            </div>
          </div>
        );
      })}
    </fieldset>
  );
}
