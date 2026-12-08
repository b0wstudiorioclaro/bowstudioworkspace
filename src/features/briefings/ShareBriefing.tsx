import { Copy, Eye, Mail, MessageCircle } from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import { appUrl } from '@/lib/supabase';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { date } from '@/utils/format';
import type { Briefing } from '@/types';
import { typesLabel } from '@/features/briefings/forms';

export const publicLink = (token: string) => `${appUrl()}#/b/${token}`;

export function ShareBriefing({ briefing, phone, email, onClose }: { briefing: Briefing; phone?: string | null; email?: string | null; onClose: () => void }) {
  const notify = useToast();
  const url = publicLink(briefing.token);
  const message = `Olá. Preparamos o briefing de ${typesLabel(briefing.types).toLowerCase()} da ${briefing.client_name}. Você responde por este link${briefing.expires_at ? ` até ${date(briefing.expires_at)}` : ''}: ${url}`;
  const digits = String(phone || '').replace(/\D/g, '');
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); notify('Link copiado'); }
    catch { notify('Não foi possível copiar. Selecione o link e copie manualmente.', { error: true }); }
  };
  return (
    <Dialog open title="Enviar briefing" description="Assim que o cliente responder, o status muda e a equipe recebe um aviso." onClose={onClose}>
      <div className="grid gap-4">
        <label className="field">Link do briefing
          <span className="flex gap-2"><input className="control" readOnly value={url} onFocus={event => event.currentTarget.select()} /><Button variant="primary" icon={<Copy size={16} />} onClick={copy}>Copiar</Button></span>
        </label>
        <div className="flex flex-wrap gap-2">
          <a className="btn" href={`https://wa.me/${digits ? (digits.length <= 11 ? `55${digits}` : digits) : ''}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener"><MessageCircle size={16} aria-hidden />WhatsApp</a>
          <a className="btn" href={`mailto:${email || ''}?subject=${encodeURIComponent(`Briefing · ${briefing.title}`)}&body=${encodeURIComponent(message)}`}><Mail size={16} aria-hidden />E-mail</a>
          <a className="btn btn-ghost" href={url} target="_blank" rel="noopener"><Eye size={16} aria-hidden />Ver como o cliente</a>
        </div>
        <label className="field">Mensagem sugerida<textarea className="control" readOnly rows={4} value={message} /></label>
      </div>
    </Dialog>
  );
}
