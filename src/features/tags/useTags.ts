import { useCallback, useMemo } from 'react';
import { Tag, type LucideIcon } from 'lucide-react';
import { friendlyError, supabase } from '@/lib/supabase';
import { useOrg } from '@/contexts/OrgContext';

/** Onde a tag aparece: serviços dos clientes, categorias dos projetos e categorias das demandas. */
export type TagScope = 'clientes' | 'projetos' | 'demandas';
export const TAG_SCOPES: Array<{ value: TagScope; label: string; hint: string }> = [
  { value: 'clientes', label: 'Clientes', hint: 'Serviços contratados e filtro da lista de clientes' },
  { value: 'projetos', label: 'Projetos', hint: 'Categoria do projeto' },
  { value: 'demandas', label: 'Demandas', hint: 'Categoria da demanda' }
];

/** Cores das tags: os mesmos tons dos status, legíveis nos temas claro e escuro. */
export const TAG_TONES = [
  { value: 'pink', label: 'Rosa' }, { value: 'blue', label: 'Azul' }, { value: 'purple', label: 'Roxo' }, { value: 'cyan', label: 'Ciano' },
  { value: 'green', label: 'Verde' }, { value: 'orange', label: 'Laranja' }, { value: 'amber', label: 'Amarelo' }, { value: 'red', label: 'Vermelho' }, { value: 'neutral', label: 'Cinza' }
] as const;
export type TagTone = typeof TAG_TONES[number]['value'];

export interface CustomTag { id: string; name: string; tone: TagTone; scopes: TagScope[] }
export interface TagMeta { label: string; tone: string; icon: LucideIcon }

const norm = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
export const sameTag = (a: string, b: string) => norm(a) === norm(b);
export const customMeta = (tag: CustomTag): TagMeta => ({ label: tag.name, tone: tag.tone, icon: Tag });

/** Tags criadas em Configurações, guardadas nas configurações da organização (só o sócio altera). */
export function useTags() {
  const { current, reload } = useOrg();
  const settings = useMemo(() => (current?.organization?.settings || {}) as Record<string, unknown>, [current]);
  const tags = useMemo(() => (Array.isArray(settings.tags) ? settings.tags as CustomTag[] : []).filter(tag => tag && tag.name), [settings]);
  const orgId = current?.organization_id;

  const save = useCallback(async (next: CustomTag[]) => {
    if (!orgId) return;
    const { error } = await supabase.from('organizations').update({ settings: { ...settings, tags: next } }).eq('id', orgId);
    if (error) throw new Error(friendlyError(error));
    await reload();
  }, [orgId, settings, reload]);

  const forScope = useCallback((scope: TagScope) => tags.filter(tag => tag.scopes.includes(scope)), [tags]);
  /** Tag criada com esse nome naquela área, se houver. */
  const find = useCallback((name: string, scope: TagScope) => tags.find(tag => tag.scopes.includes(scope) && sameTag(tag.name, name)), [tags]);
  return { tags, save, forScope, find };
}
