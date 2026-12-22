import type { Project, ProjectLink, ProjectLinkKind } from '@/types';

export function projectUrl(value: string) {
  const raw = value.trim();
  if (!raw) return '';
  const url = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw);
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || !url.hostname.includes('.') || /^(?!https?:)[a-z]+:/i.test(raw)) throw new Error('Link inválido');
  return url.href;
}

function savedUrl(value: unknown) {
  if (typeof value !== 'string') return '';
  try { return projectUrl(value); } catch { return ''; }
}

export const LINK_KINDS: Record<ProjectLinkKind, { label: string; plural: string; empty: string }> = {
  materiais: { label: 'Materiais', plural: 'Links de materiais', empty: 'Materiais' },
  visualizacao: { label: 'Visualização', plural: 'Links de visualização', empty: 'Visualização' }
};

/** Nome exibido do link: o nome dado ou o serviço (Drive, Figma…), senão o domínio. */
export function linkSource(url: string | null | undefined) {
  if (!url) return 'Link';
  if (/drive\.google|docs\.google/i.test(url)) return 'Google Drive';
  if (/figma\.com/i.test(url)) return 'Figma';
  if (/dropbox/i.test(url)) return 'Dropbox';
  if (/canva\.com/i.test(url)) return 'Canva';
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return 'Link'; }
}

/** Lista limpa: só links válidos, tipos conhecidos, sem repetir o mesmo endereço no mesmo tipo. */
export function cleanLinks(value: unknown): ProjectLink[] {
  let list = value;
  if (typeof list === 'string') { try { list = JSON.parse(list); } catch { return []; } }
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: ProjectLink[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const kind = (item as ProjectLink).kind;
    const url = savedUrl((item as ProjectLink).url);
    if (!url || typeof kind !== 'string' || !Object.hasOwn(LINK_KINDS, kind) || seen.has(kind + url)) continue;
    seen.add(kind + url);
    const label = typeof (item as ProjectLink).label === 'string' ? (item as ProjectLink).label.trim().slice(0, 120) : '';
    out.push({ kind, label, url });
  }
  return out;
}

// No Supabase, os links e a foto ficam no marcador já usado pelos projetos antigos.
const marker = '\n<!--bow-project-v1:';
type MediaSource = Pick<Project, 'description' | 'project_url' | 'materials_url' | 'photo_url'> & { links?: unknown };
export function readMedia(project: MediaSource | null) {
  const description = project?.description || '';
  const at = description.lastIndexOf(marker);
  let notes = description, link = project?.project_url || '', materials = project?.materials_url || '', photo = project?.photo_url || '';
  let links: unknown = project?.links;
  if (at >= 0 && description.endsWith('-->')) {
    try {
      const data = JSON.parse(description.slice(at + marker.length, -3));
      if (typeof data.link === 'string' && typeof data.photo === 'string') {
        notes = description.slice(0, at);
        link = data.link;
        if (typeof data.materials === 'string') materials = data.materials;
        if (Array.isArray(data.links)) links = data.links;
        photo = data.photo;
      }
    } catch { /* Preserva observações com conteúdo não reconhecido. */ }
  }
  let list = cleanLinks(links);
  // Projetos anteriores: o link de materiais único vira o primeiro da lista.
  const single = savedUrl(materials);
  if (single && !list.some(item => item.kind === 'materiais' && item.url === single)) list = [{ kind: 'materiais', label: '', url: single }, ...list];
  return {
    notes, link: savedUrl(link), materials: list.find(item => item.kind === 'materiais')?.url || '',
    links: list, photo: /^(https:\/\/|data:image\/webp;base64,)/i.test(photo) ? photo : ''
  };
}

export function mediaFields(local: boolean, description: string, link: string, photo: string, links: ProjectLink[] = []) {
  const notes = description.trim();
  const list = cleanLinks(links);
  // O primeiro link de materiais continua no campo antigo para versões anteriores do app.
  const materials = list.find(item => item.kind === 'materiais')?.url || '';
  if (local) return { description: notes || null, project_url: link || null, materials_url: materials || null, photo_url: photo || null, links: list };
  return { description: link || photo || list.length ? notes + marker + JSON.stringify({ link, photo, materials: materials || undefined, links: list.length ? list : undefined }) + '-->' : notes || null };
}
