import { useCallback, useMemo } from 'react';
import { SERVICES, serviceMeta } from '@/features/clients/meta';
import { customMeta, sameTag, useTags, type TagMeta } from '@/features/tags/useTags';

/** Serviços padrão mais as tags de Clientes criadas em Configurações, com cor e ícone de cada um. */
export function useServiceCatalog() {
  const { forScope } = useTags();
  const extra = useMemo(() => forScope('clientes').filter(tag => !SERVICES.some(service => sameTag(service.label, tag.name))), [forScope]);
  const catalog = useMemo<TagMeta[]>(() => [...SERVICES, ...extra.map(customMeta)], [extra]);
  const meta = useCallback((name: string): TagMeta => {
    const tag = extra.find(item => sameTag(item.name, name));
    return tag ? customMeta(tag) : serviceMeta(name);
  }, [extra]);
  return { catalog, meta };
}
