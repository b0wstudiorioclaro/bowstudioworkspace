import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/utils/format';

interface Base { label: string; hint?: string; error?: string; className?: string }
export interface Option { value: string; label: string }

function Wrapper({ label, hint, error, className, id, children }: Base & { id: string; children: ReactNode }) {
  return (
    <div className={cn('field', className)}>
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && !error && <small id={`${id}-hint`} className="font-normal text-[var(--muted)]">{hint}</small>}
      {error && <small id={`${id}-error`} role="alert" className="font-medium text-[var(--red)]">{error}</small>}
    </div>
  );
}

const describedBy = (id: string, base: Base) => base.error ? `${id}-error` : base.hint ? `${id}-hint` : undefined;

export function TextField({ label, hint, error, className, ...rest }: Base & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return <Wrapper {...{ label, hint, error, className, id }}><input id={id} className="control" aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, { label, hint, error })} {...rest} /></Wrapper>;
}

export function TextArea({ label, hint, error, className, ...rest }: Base & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return <Wrapper {...{ label, hint, error, className, id }}><textarea id={id} className="control" aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, { label, hint, error })} {...rest} /></Wrapper>;
}

export function SelectField({ label, hint, error, className, options, placeholder, ...rest }: Base & SelectHTMLAttributes<HTMLSelectElement> & { options: Option[]; placeholder?: string }) {
  const id = useId();
  return (
    <Wrapper {...{ label, hint, error, className, id }}>
      <select id={id} className="control" aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, { label, hint, error })} {...rest}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </Wrapper>
  );
}

export function Checkbox({ label, hint, ...rest }: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex min-h-10 cursor-pointer items-center gap-3 font-medium">
      <input type="checkbox" className="size-4 accent-[var(--brand)]" {...rest} />
      <span>{label}{hint && <small className="block font-normal text-[var(--muted)]">{hint}</small>}</span>
    </label>
  );
}
