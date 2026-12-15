import { friendlyError, supabase } from '@/lib/supabase';

const IMAGE = /^image\/(png|jpe?g|webp|gif)$/;

/** Reduz a imagem para no máximo `max` px (lado maior) e converte para WebP, mantendo a transparência. */
export async function resizeImage(file: File, max = 320): Promise<Blob> {
  if (!IMAGE.test(file.type)) throw new Error('Use uma imagem PNG, JPG, WebP ou GIF.');
  if (file.size > 8 * 1024 * 1024) throw new Error('A imagem pode ter até 8 MB.');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Não foi possível processar a imagem.')), 'image/webp', 0.9));
}

/**
 * Logo de cliente: vai para o bucket público "avatars", na pasta da própria pessoa (exigência da política
 * do Storage), com nome novo a cada envio. Devolve o endereço público para gravar em clients.logo_url.
 */
export async function uploadLogo(file: File, userId: string): Promise<string> {
  const blob = await resizeImage(file);
  const path = `${userId}/logos/${crypto.randomUUID()}.webp`;
  const sent = await supabase.storage.from('avatars').upload(path, blob, { contentType: 'image/webp', cacheControl: '31536000' });
  if (sent.error) throw new Error(friendlyError(sent.error));
  return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
}

/** Arquivo do cliente no bucket privado org-files (pasta da organização). Até 25 MB. */
export async function uploadClientFile(file: File, orgId: string, clientId: string) {
  if (file.size > 25 * 1024 * 1024) throw new Error('O arquivo pode ter até 25 MB. Para arquivos maiores, use um link do Drive.');
  const safe = file.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '-').slice(-80) || 'arquivo';
  const path = `${orgId}/clients/${clientId}/${Date.now()}-${safe}`;
  const sent = await supabase.storage.from('org-files').upload(path, file, { contentType: file.type || 'application/octet-stream' });
  if (sent.error) throw new Error(friendlyError(sent.error));
  return path;
}

/** Link temporário (1 hora) para abrir um arquivo privado. */
export async function openFileUrl(path: string) {
  const { data, error } = await supabase.storage.from('org-files').createSignedUrl(path, 3600);
  if (error || !data) throw new Error(friendlyError(error) || 'Arquivo indisponível.');
  // Modo local: o navegador bloqueia abrir data: numa aba; vira um endereço blob: do mesmo site.
  if (data.signedUrl.startsWith('data:')) return URL.createObjectURL(await (await fetch(data.signedUrl)).blob());
  return data.signedUrl;
}
