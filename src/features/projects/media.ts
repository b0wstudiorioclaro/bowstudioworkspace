import type { Project } from '@/types';

export function projectUrl(value: string) {
  const raw = value.trim();
  if (!raw) return '';
  const url = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw);
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || !url.hostname.includes('.') || /^(?!https?:)[a-z]+:/i.test(raw)) throw new Error('Link inválido');
  return url.href;
}

function savedUrl(value: string) {
  try { return projectUrl(value); } catch { return ''; }
}

// No Supabase, os links e a foto ficam no marcador já usado pelos projetos antigos.
const marker = '\n<!--bow-project-v1:';
export function readMedia(project: Pick<Project, 'description' | 'project_url' | 'materials_url' | 'photo_url'> | null) {
  const description = project?.description || '';
  const at = description.lastIndexOf(marker);
  let notes = description, link = project?.project_url || '', materials = project?.materials_url || '', photo = project?.photo_url || '';
  if (at >= 0 && description.endsWith('-->')) {
    try {
      const data = JSON.parse(description.slice(at + marker.length, -3));
      if (typeof data.link === 'string' && typeof data.photo === 'string') {
        notes = description.slice(0, at);
        link = data.link;
        if (typeof data.materials === 'string') materials = data.materials;
        photo = data.photo;
      }
    } catch { /* Preserva observações com conteúdo não reconhecido. */ }
  }
  return { notes, link: savedUrl(link), materials: savedUrl(materials), photo: /^(https:\/\/|data:image\/webp;base64,)/i.test(photo) ? photo : '' };
}

export function mediaFields(local: boolean, description: string, link: string, photo: string, materials = '') {
  const notes = description.trim();
  if (local) return { description: notes || null, project_url: link || null, materials_url: materials || null, photo_url: photo || null };
  return { description: link || photo || materials ? notes + marker + JSON.stringify({ link, photo, materials: materials || undefined }) + '-->' : notes || null };
}
