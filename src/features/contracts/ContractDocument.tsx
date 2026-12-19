import { useState } from 'react';
import { CheckCheck, Download, FileText, Paperclip } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Layout';
import { useToast } from '@/contexts/ToastContext';
import { date, dateTime, money } from '@/utils/format';
import { downloadOriginal, exportContract, type DocumentCopy } from './documents';

export function ContractDocument({ doc }: { doc: DocumentCopy }) {
  const [busy, setBusy] = useState('');
  const notify = useToast();
  const download = async (format: 'PDF' | 'DOCX') => {
    setBusy(format);
    try { await exportContract(doc, format); }
    catch { notify('Não foi possível exportar o contrato. Tente novamente.', { error: true }); }
    finally { setBusy(''); }
  };
  return <Panel className="grid content-start gap-5 [overflow-wrap:anywhere] sm:!p-7">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="flex items-center gap-2 font-bold text-accent"><FileText size={18} />{doc.company_name}</span>
      <div className="flex gap-2">{(['PDF', 'DOCX'] as const).map(format =>
        <Button key={format} icon={<Download size={15} />} disabled={!!busy} loading={busy === format} onClick={() => void download(format)}>{format}</Button>)}</div>
    </div>
    <div><h2 className="text-2xl">{doc.title}</h2><p className="mt-1 text-muted">Contratante · {doc.client_name}</p></div>
    <div className="contract-value">
      <span className="text-xs font-bold text-muted">Valor do contrato</span>
      <strong>{money(doc.contract_value)}</strong>
      {doc.payment_method && <p>{doc.payment_method}</p>}
      {doc.expires_at && <p>Vigência até {date(doc.expires_at)}</p>}
    </div>
    {doc.body && <div className="whitespace-pre-wrap text-[15px] leading-7">{doc.body}</div>}
    {doc.attachment_name && <div className="grid gap-2 border-t border-line pt-4">
      <button type="button" className="flex min-h-11 items-center gap-2 text-left font-bold text-accent" onClick={() => downloadOriginal(doc)}>
        <Paperclip size={16} className="shrink-0" />Baixar original · {doc.attachment_name}
      </button>
      <p className="text-sm text-muted">O arquivo faz parte do contrato. Guarde-o junto com a cópia em PDF ou DOCX.</p>
    </div>}
    {doc.signed_at && <section className="grid gap-1 border-t border-line pt-5">
      <h3 className="flex items-center gap-2 text-[var(--green)]"><CheckCheck size={18} />{doc.signer_name ? 'Assinatura eletrônica' : 'Assinatura externa'}</h3>
      {doc.signature && <img src={doc.signature} className="my-2 w-64 rounded-xl bg-white" alt="Assinatura desenhada" />}
      {doc.signer_name ? <><strong>{doc.signer_name} · {doc.signer_email}</strong><p>Aceite em {dateTime(doc.signed_at)}</p></>
        : <p>Assinado em {date(doc.signed_at)}. Confira o arquivo original.</p>}
    </section>}
    <small className="text-subtle">Documento {doc.id}</small>
  </Panel>;
}
