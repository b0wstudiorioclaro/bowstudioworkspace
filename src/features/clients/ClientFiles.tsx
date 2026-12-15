import { useState, type FormEvent } from 'react';
import { ExternalLink, FileText, FolderOpen, Link2, Paperclip, Plus, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useRecords } from '@/hooks/useRecords';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { useConfirm } from '@/components/ui/Confirm';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/ui/Feedback';
import { Panel } from '@/components/ui/Layout';
import { openFileUrl, uploadClientFile } from '@/services/media';
import { dateTime } from '@/utils/format';
import type { ClientFile } from '@/types';

const size = (bytes: number | null) => bytes == null ? '' : bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
const source = (url: string | null) => {
  if (!url) return 'Link';
  if (/drive\.google|docs\.google/i.test(url)) return 'Google Drive';
  if (/figma\.com/i.test(url)) return 'Figma';
  if (/dropbox/i.test(url)) return 'Dropbox';
  if (/canva\.com/i.test(url)) return 'Canva';
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return 'Link'; }
};

/** Arquivos do cliente: links (Drive, Figma, pastas) e arquivos enviados ao workspace. */
export function ClientFiles({ clientId, clientName }: { clientId: string; clientName: string }) {
  const { can, orgId } = useCurrentOrg();
  const notify = useToast();
  const confirm = useConfirm();
  const files = useRecords<ClientFile>('client_files', { match: { client_id: clientId } });
  const [link, setLink] = useState({ name: '', url: '' });
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const editable = can.editClients;

  const addLink = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    const url = link.url.trim();
    if (!/^https?:\/\//i.test(url)) { setError('Cole um link que comece com http:// ou https://.'); return; }
    try {
      await files.insert({ client_id: clientId, kind: 'link', url, name: link.name.trim() || source(url) } as Partial<ClientFile>);
      setLink({ name: '', url: '' });
      notify('Link adicionado');
    } catch (failure) { setError((failure as Error).message); }
  };

  const upload = async (list: FileList | null) => {
    if (!list?.length) return;
    setUploading(true); setError('');
    try {
      for (const file of Array.from(list)) {
        const path = await uploadClientFile(file, orgId, clientId);
        await files.insert({ client_id: clientId, kind: 'file', file_path: path, name: file.name, mime_type: file.type || null, size_bytes: file.size } as Partial<ClientFile>);
      }
      notify(list.length > 1 ? `${list.length} arquivos enviados` : 'Arquivo enviado');
    } catch (failure) { setError((failure as Error).message); }
    finally { setUploading(false); }
  };

  const open = async (file: ClientFile) => {
    if (file.kind === 'link' && file.url) { window.open(file.url, '_blank', 'noopener'); return; }
    // Abre a aba antes do await para o navegador não bloquear o pop-up.
    const tab = window.open('', '_blank');
    try { const url = await openFileUrl(file.file_path!); if (tab) tab.location.href = url; else window.location.assign(url); }
    catch (failure) { tab?.close(); notify((failure as Error).message, { error: true }); }
  };

  const destroy = async (file: ClientFile) => {
    if (!await confirm({ title: 'Remover arquivo?', message: `“${file.name}” sai da lista de ${clientName}.${file.kind === 'file' ? ' O arquivo enviado também é apagado.' : ' O link original continua existindo.'}` })) return;
    try {
      await files.remove(file.id);
      if (file.file_path) await supabase.storage.from('org-files').remove([file.file_path]);
      notify('Arquivo removido');
    } catch (failure) { notify((failure as Error).message, { error: true }); }
  };

  return (
    <Panel title="Arquivos" actions={editable && (
      <label className="btn cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--accent)]" aria-busy={uploading || undefined}>
        <Paperclip size={16} aria-hidden />{uploading ? 'Enviando…' : 'Enviar arquivos'}
        <input type="file" multiple className="sr-only" disabled={uploading} onChange={event => { void upload(event.target.files); event.target.value = ''; }} />
      </label>
    )}>
      {editable && (
        <form onSubmit={addLink} className="mb-4 grid gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface-1)] p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] sm:items-end">
          <TextField label="Link do Drive, Figma ou pasta" type="url" placeholder="https://drive.google.com/…" value={link.url} onChange={event => setLink({ ...link, url: event.target.value })} />
          <TextField label="Nome (opcional)" placeholder="Ex.: Pasta de entregas" value={link.name} onChange={event => setLink({ ...link, name: event.target.value })} />
          <Button type="submit" variant="primary" icon={<Plus size={16} />} disabled={!link.url.trim()}>Adicionar link</Button>
        </form>
      )}
      {error && <div className="mb-3"><ErrorBanner message={error} /></div>}
      {files.error && <ErrorBanner message={files.error} onRetry={files.reload} />}
      {files.loading ? <Skeleton rows={3} /> : !files.rows.length ? (
        <EmptyState icon={FolderOpen} title="Nenhum arquivo ainda" text={editable ? 'Cole o link da pasta do Drive ou envie arquivos (até 25 MB cada).' : 'Quem edita clientes pode adicionar links e arquivos.'} />
      ) : (
        <ul className="grid gap-2">
          {files.rows.map(file => {
            const Icon = file.kind === 'link' ? Link2 : FileText;
            return (
              <li key={file.id} className="flex items-center gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface-1)] p-2.5 pl-3">
                <span aria-hidden className={`badge ${file.kind === 'link' ? 'tone-blue' : 'tone-purple'} !grid size-10 shrink-0 place-items-center !rounded-xl !p-0`}><Icon size={18} /></span>
                <button type="button" onClick={() => void open(file)} className="min-w-0 flex-1 rounded-lg text-left">
                  <strong className="block truncate">{file.name}</strong>
                  <small className="block truncate text-[var(--muted)]">{file.kind === 'link' ? source(file.url) : ['Arquivo', size(file.size_bytes)].filter(Boolean).join(' · ')} · {dateTime(file.created_at)}</small>
                </button>
                <Button variant="ghost" iconOnly label={`Abrir ${file.name}`} icon={<ExternalLink size={16} />} onClick={() => void open(file)} />
                {editable && <Button variant="ghost" iconOnly label={`Remover ${file.name}`} icon={<Trash2 size={16} />} onClick={() => void destroy(file)} />}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
