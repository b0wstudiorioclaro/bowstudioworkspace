import { Eye, FolderOpen, Link2, Plus, Trash2 } from 'lucide-react';
import type { ClientFile, ProjectLink, ProjectLinkKind } from '@/types';
import { LINK_KINDS, linkSource, projectUrl } from './media';

const ICONS = { materiais: FolderOpen, visualizacao: Eye } as const;
const HINTS: Record<ProjectLinkKind, string> = {
  materiais: 'Drive, Figma, pastas com arquivos do cliente. Também aparecem em Arquivos, no cadastro do cliente.',
  visualizacao: 'Links para o cliente ver como o projeto está ficando: protótipo, site em teste, apresentação.'
};
const same = (value: string | null | undefined) => { try { return projectUrl(value || ''); } catch { return (value || '').trim(); } };

/** Editor dos links do projeto, um grupo por tipo, com linhas que podem ser acrescentadas e removidas. */
export function ProjectLinks({ links, onChange, clientFiles }: {
  links: ProjectLink[]; onChange: (links: ProjectLink[]) => void; clientFiles: ClientFile[];
}) {
  const update = (index: number, patch: Partial<ProjectLink>) => onChange(links.map((item, at) => at === index ? { ...item, ...patch } : item));
  const remove = (index: number) => onChange(links.filter((_, at) => at !== index));
  const add = (kind: ProjectLinkKind, url = '', label = '') => onChange([...links, { kind, url, label }]);

  // Links já salvos nos Arquivos do cliente que ainda não estão neste projeto.
  const used = new Set(links.filter(item => item.kind === 'materiais').map(item => same(item.url)));
  const suggestions = clientFiles.filter(file => file.kind === 'link' && file.url && !used.has(same(file.url)));

  return (
    <div className="grid gap-5 sm:col-span-2">
      {(Object.keys(LINK_KINDS) as ProjectLinkKind[]).map(kind => {
        const Icon = ICONS[kind];
        const rows = links.map((item, index) => ({ item, index })).filter(row => row.item.kind === kind);
        return (
          <fieldset key={kind} className="grid gap-2">
            <legend className="mb-1 flex items-center gap-2 text-sm font-bold"><Icon size={16} aria-hidden className="text-[var(--accent)]" />{LINK_KINDS[kind].plural}</legend>
            <p className="-mt-1 text-[12.5px] text-[var(--muted)] text-pretty">{HINTS[kind]}</p>
            {rows.map(({ item, index }, position) => (
              <div key={index} className="grid gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface-1)] p-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] sm:items-center sm:border-0 sm:bg-transparent sm:p-0">
                <input className="control" aria-label={`Nome do link de ${LINK_KINDS[kind].label.toLowerCase()} ${position + 1}`} placeholder={item.url ? linkSource(same(item.url)) : 'Nome (opcional)'}
                  maxLength={120} value={item.label} onChange={event => update(index, { label: event.target.value })} />
                <input className="control" type="url" inputMode="url" aria-label={`Endereço do link de ${LINK_KINDS[kind].label.toLowerCase()} ${position + 1}`} placeholder="https://"
                  value={item.url} onChange={event => update(index, { url: event.target.value })} />
                <button type="button" className="btn btn-icon justify-self-end" aria-label={`Remover link de ${LINK_KINDS[kind].label.toLowerCase()} ${position + 1}`} title="Remover link" onClick={() => remove(index)}>
                  <Trash2 size={16} aria-hidden />
                </button>
              </div>
            ))}
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => add(kind)}><Plus size={16} aria-hidden />{rows.length ? 'Adicionar outro' : 'Adicionar link'}</button>
              {kind === 'materiais' && suggestions.map(file => (
                <button key={file.id} type="button" className="badge tone-blue !min-h-9 max-w-full gap-1.5 !px-3 hover:brightness-125" title={`Usar ${file.url}`}
                  onClick={() => add('materiais', file.url!, file.name)}>
                  <Link2 size={14} aria-hidden className="shrink-0" /><span className="truncate">{file.name}</span>
                </button>
              ))}
            </div>
            {kind === 'materiais' && suggestions.length > 0 && <small className="text-[12px] text-[var(--muted)]">Os botões azuis são links já salvos no cliente: toque para usar neste projeto.</small>}
          </fieldset>
        );
      })}
    </div>
  );
}
