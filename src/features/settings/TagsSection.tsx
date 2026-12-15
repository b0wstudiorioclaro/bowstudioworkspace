import { useState, type FormEvent } from 'react';
import { Check, Pencil, Plus, Tag, Trash2 } from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import { useConfirm } from '@/components/ui/Confirm';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { SERVICES } from '@/features/clients/meta';
import { sameTag, TAG_SCOPES, TAG_TONES, useTags, type CustomTag, type TagScope, type TagTone } from '@/features/tags/useTags';
import { cn, uid } from '@/utils/format';

const blank = { name: '', tone: 'pink' as TagTone, scopes: ['clientes'] as TagScope[] };

/** Tags próprias: nome, cor e onde aparecem (serviços dos clientes, categorias de projetos e de demandas). */
export function TagsSection() {
  const { tags, save } = useTags();
  const notify = useToast();
  const confirm = useConfirm();
  const [draft, setDraft] = useState(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const toggleScope = (scope: TagScope) => setDraft(current => ({ ...current, scopes: current.scopes.includes(scope) ? current.scopes.filter(item => item !== scope) : [...current.scopes, scope] }));
  const reset = () => { setDraft(blank); setEditing(null); setError(''); };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const name = draft.name.trim().replace(/,/g, ' ');
    if (!name) { setError('Dê um nome para a tag.'); return; }
    if (!draft.scopes.length) { setError('Escolha pelo menos um lugar onde a tag aparece.'); return; }
    if (tags.some(tag => tag.id !== editing && sameTag(tag.name, name))) { setError('Já existe uma tag com esse nome.'); return; }
    if (draft.scopes.includes('clientes') && SERVICES.some(service => sameTag(service.label, name))) { setError(`“${name}” já é um serviço padrão dos clientes.`); return; }
    setSaving(true); setError('');
    try {
      const tag: CustomTag = { id: editing || uid(), name, tone: draft.tone, scopes: draft.scopes };
      await save(editing ? tags.map(item => item.id === editing ? tag : item) : [...tags, tag]);
      notify(editing ? 'Tag atualizada' : 'Tag criada');
      reset();
    } catch (failure) { setError((failure as Error).message); }
    finally { setSaving(false); }
  };

  const edit = (tag: CustomTag) => { setEditing(tag.id); setDraft({ name: tag.name, tone: tag.tone, scopes: tag.scopes }); setError(''); };
  const remove = async (tag: CustomTag) => {
    if (!await confirm({ title: 'Excluir tag?', message: `“${tag.name}” deixa de aparecer nas opções. Os registros que já usam esse nome continuam com ele, sem a cor.`, confirm: 'Excluir' })) return;
    try { await save(tags.filter(item => item.id !== tag.id)); notify('Tag excluída'); if (editing === tag.id) reset(); }
    catch (failure) { notify((failure as Error).message, { error: true }); }
  };

  const scopeLabel = (scopes: TagScope[]) => TAG_SCOPES.filter(scope => scopes.includes(scope.value)).map(scope => scope.label).join(', ');

  return (
    <div className="grid gap-6">
      <p className="max-w-2xl text-[14px] text-[var(--muted)] text-pretty">Crie tags com nome e cor e escolha onde elas aparecem: como serviço dos clientes, como categoria de projetos ou como categoria de demandas. Elas entram junto com as opções padrão.</p>

      <form onSubmit={submit} className="grid max-w-2xl gap-4 rounded-2xl border border-[var(--outline)] bg-[var(--surface-1)] p-4 sm:p-5" aria-labelledby="tag-form-title">
        <h3 id="tag-form-title" className="font-display text-[17px] font-medium">{editing ? 'Editar tag' : 'Nova tag'}</h3>
        <TextField label="Nome da tag" required maxLength={40} value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} placeholder="Ex.: Fotografia de produto" />

        <fieldset className="grid gap-2">
          <legend className="mb-1 text-[13px] font-bold text-[var(--muted)]">Cor</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Cor da tag">
            {TAG_TONES.map(tone => (
              <button key={tone.value} type="button" role="radio" aria-checked={draft.tone === tone.value} onClick={() => setDraft({ ...draft, tone: tone.value })}
                className={cn(`badge tone-${tone.value} !min-h-9 !px-3 !text-[13px]`, draft.tone === tone.value ? 'shadow-[inset_0_0_0_2px_var(--tone-fg)]' : 'opacity-70 hover:opacity-100')}>
                {draft.tone === tone.value && <Check size={13} aria-hidden />}{tone.label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="grid gap-2">
          <legend className="mb-1 text-[13px] font-bold text-[var(--muted)]">Onde aparece</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {TAG_SCOPES.map(scope => (
              <label key={scope.value} className={cn('flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors', draft.scopes.includes(scope.value) ? 'border-[var(--brand)] bg-[color-mix(in_srgb,var(--brand)_8%,transparent)]' : 'border-[var(--line)] hover:border-[var(--line-strong)]')}>
                <input type="checkbox" className="mt-0.5 size-4 accent-[var(--brand)]" checked={draft.scopes.includes(scope.value)} onChange={() => toggleScope(scope.value)} />
                <span className="grid gap-0.5"><strong className="text-[14px]">{scope.label}</strong><small className="text-[12px] text-[var(--muted)]">{scope.hint}</small></span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[13px] text-[var(--muted)]">Prévia:</span>
          <span className={`badge tone-${draft.tone}`}><Tag size={13} aria-hidden />{draft.name.trim() || 'Nome da tag'}</span>
        </div>
        {error && <p role="alert" className="text-[14px] text-[var(--red)]">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" type="submit" loading={saving} icon={editing ? <Check size={16} /> : <Plus size={16} />}>{editing ? 'Salvar tag' : 'Criar tag'}</Button>
          {editing && <Button onClick={reset}>Cancelar</Button>}
        </div>
      </form>

      <section aria-labelledby="tag-list-title" className="grid gap-3">
        <h3 id="tag-list-title" className="font-display text-[17px] font-medium">Suas tags ({tags.length})</h3>
        {!tags.length ? <p className="text-[14px] text-[var(--muted)]">Nenhuma tag criada ainda.</p> : (
          <ul className="grid max-w-2xl divide-y divide-[var(--line)] rounded-2xl border border-[var(--outline)] bg-[var(--surface-1)]">
            {tags.map(tag => (
              <li key={tag.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <span className="grid gap-1">
                  <span className={`badge tone-${tag.tone} justify-self-start`}><Tag size={13} aria-hidden />{tag.name}</span>
                  <small className="text-[12px] text-[var(--muted)]">Aparece em: {scopeLabel(tag.scopes)}</small>
                </span>
                <span className="flex gap-1">
                  <Button variant="ghost" iconOnly label={`Editar ${tag.name}`} icon={<Pencil size={16} />} onClick={() => edit(tag)} />
                  <Button variant="ghost" iconOnly label={`Excluir ${tag.name}`} icon={<Trash2 size={16} />} onClick={() => void remove(tag)} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
