export function projectUrl(value: string) {
  const raw = value.trim();
  if (!raw) return '';
  const url = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw);
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || !url.hostname.includes('.') || /^(?!https?:)[a-z]+:/i.test(raw)) throw new Error('Link inválido');
  return url.href;
}

// Compatibility with hosted databases without the two optional SQLite columns.
const marker = '\n<!--bow-project-v1:';
export function readMedia(project: { description: string | null; project_url?: string | null; photo_url?: string | null } | null) {
  const description = project?.description || '';
  const at = description.lastIndexOf(marker);
  let notes = description, link = project?.project_url || '', photo = project?.photo_url || '';
  if (at >= 0 && description.endsWith('-->')) {
    try {
      const data = JSON.parse(description.slice(at + marker.length, -3));
      if (typeof data.link === 'string' && typeof data.photo === 'string') {
        notes = description.slice(0, at);
        link = data.link;
        photo = data.photo;
      }
    } catch { /* Keep unrecognized notes intact. */ }
  }
  try { link = projectUrl(link); } catch { link = ''; }
  return { notes, link, photo: /^(https:\/\/|data:image\/webp;base64,)/i.test(photo) ? photo : '' };
}

export function mediaFields(local: boolean, description: string, link: string, photo: string) {
  const notes = description.trim();
  if (local) return { description: notes || null, project_url: link || null, photo_url: photo || null };
  return { description: link || photo ? notes + marker + JSON.stringify({ link, photo }) + '-->' : notes || null };
}
