import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { parseMoney } from '@/utils/format';
import { Checkbox, SelectField, TextArea, TextField, type Option } from '@/components/ui/Field';

export interface FieldSpec {
  name: string;
  label: string;
  type?: 'text' | 'email' | 'tel' | 'url' | 'date' | 'time' | 'number' | 'money' | 'textarea' | 'select' | 'checkbox';
  options?: Option[];
  required?: boolean;
  hint?: string;
  placeholder?: string;
  full?: boolean;
}

type Values = Record<string, string | boolean>;
export const toValues = (source: object | null | undefined, fields: FieldSpec[]): Values => {
  const row = (source || {}) as Record<string, unknown>;
  return Object.fromEntries(fields.map(field => {
    if (field.type === 'checkbox') return [field.name, Boolean(row[field.name])];
    const value = row[field.name] == null ? '' : String(row[field.name]);
    // Seletor obrigatório começa na primeira opção, igual ao que a tela mostra.
    if (!value && field.type === 'select' && field.required) return [field.name, field.options?.[0]?.value ?? ''];
    return [field.name, value];
  }));
};

/** Converte o formulário em valores do banco: vazio vira null e números viram number. */
export function fromValues(values: Values, fields: FieldSpec[]) {
  return Object.fromEntries(fields.map(field => {
    const value = values[field.name];
    if (field.type === 'checkbox') return [field.name, Boolean(value)];
    if (value === '' || value == null) return [field.name, null];
    if (field.type === 'money') return [field.name, parseMoney(String(value))];
    if (field.type === 'number') return [field.name, Number(String(value).replace(',', '.'))];
    return [field.name, typeof value === 'string' ? value.trim() : value];
  }));
}

/** Formulário gerado a partir de uma lista de campos, com validação e erro do banco no rodapé. */
export function RecordForm({ open, title, fields, initial, onClose, onSubmit, submitLabel = 'Salvar', extraActions }: {
  open: boolean; title: string; fields: FieldSpec[]; initial?: object | null; onClose: () => void;
  onSubmit: (values: Record<string, unknown>) => Promise<void>; submitLabel?: string; extraActions?: React.ReactNode;
}) {
  const [values, setValues] = useState<Values>(() => toValues(initial, fields));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (name: string, value: string | boolean) => { setValues(current => ({ ...current, [name]: value })); setErrors(current => ({ ...current, [name]: '' })); };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found: Record<string, string> = {};
    for (const field of fields) {
      const value = values[field.name];
      if (field.required && (value === '' || value == null)) found[field.name] = 'Preencha este campo.';
      if ((field.type === 'number' || field.type === 'money') && value !== '' && Number.isNaN(field.type === 'money' ? parseMoney(String(value)) : Number(String(value).replace(',', '.')))) found[field.name] = 'Informe um número.';
    }
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    setFailure('');
    try { await onSubmit(fromValues(values, fields)); onClose(); }
    catch (error) { setFailure(error instanceof Error ? error.message : 'Não foi possível salvar.'); }
    finally { setSaving(false); }
  };

  return (
    <Dialog open={open} title={title} onClose={onClose}
      footer={<>{extraActions}{failure && <p role="alert" className="mr-auto text-[var(--red)]">{failure}</p>}<Button onClick={onClose}>Cancelar</Button><Button variant="primary" type="submit" form="record-form" loading={saving}>{submitLabel}</Button></>}>
      <form id="record-form" noValidate onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {fields.map(field => {
          const common = { key: field.name, label: field.label + (field.required ? ' *' : ''), hint: field.hint, error: errors[field.name], className: field.full || field.type === 'textarea' ? 'sm:col-span-2' : '' };
          const value = values[field.name];
          if (field.type === 'checkbox') return <div key={field.name} className="sm:col-span-2"><Checkbox label={field.label} hint={field.hint} checked={Boolean(value)} onChange={event => set(field.name, event.target.checked)} /></div>;
          if (field.type === 'textarea') return <TextArea {...common} value={String(value)} onChange={event => set(field.name, event.target.value)} />;
          if (field.type === 'select') return <SelectField {...common} value={String(value)} options={field.options || []} placeholder={field.required ? undefined : '—'} onChange={event => set(field.name, event.target.value)} />;
          return <TextField {...common} type={field.type === 'money' || field.type === 'number' ? 'text' : field.type || 'text'} inputMode={field.type === 'money' || field.type === 'number' ? 'decimal' : undefined}
            placeholder={field.placeholder} value={String(value)} onChange={event => set(field.name, event.target.value)} />;
        })}
      </form>
    </Dialog>
  );
}
