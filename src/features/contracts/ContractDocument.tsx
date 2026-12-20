import { useState } from 'react';
import { CheckCheck, Download, FileText, Paperclip } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Layout';
import { useToast } from '@/contexts/ToastContext';
import { date, dateTime } from '@/utils/format';
import { downloadOriginal, exportContract, summary, type DocumentCopy } from './documents';
import { parseBody } from './templates';

export function ContractDocument({ doc }: { doc: DocumentCopy }) {
  const [busy, setBusy] = useState('');
  const notify = useToast();
  const download = async (format: 'PDF' | 'DOCX') => {
    setBusy(format);
    try { await exportContract(doc, format); }
    catch { notify('Não foi possível exportar o contrato. Tente novamente.', { error: true }); }
    finally { setBusy(''); }
  };
  return <Panel className="grid min-w-0 content-start gap-5 [overflow-wrap:anywhere] sm:!p-7">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="flex items-center gap-2 font-bold text-accent"><FileText size={18} />{doc.company_name}</span>
      <div className="flex gap-2">{(['PDF', 'DOCX'] as const).map(format =>
        <Button key={format} icon={<Download size={15} />} disabled={!!busy} loading={busy === format} onClick={() => void download(format)}>{format}</Button>)}</div>
    </div>
    <div><h2 className="text-2xl">{doc.title}</h2><p className="mt-1 text-muted">Contratante · {doc.client_name}</p></div>
    <dl className="contract-value contract-summary">{summary(doc).map(([label, value], index) =>
      <div key={label}><dt className="text-xs font-bold text-muted">{label}</dt><dd>{index ? value : <strong>{value}</strong>}</dd></div>)}</dl>
    {doc.body && <div className="contract-body">{parseBody(doc.body).map((block, index) => block.kind === 'heading'
      ? <h3 key={index}>{block.text}</h3>
      : <p key={index}>{block.label && <strong>{block.label} </strong>}{block.text}</p>)}</div>}
    {doc.attachment_name && <div className="grid gap-2 border-t border-line pt-4">
      <button type="button" className="flex min-h-11 items-center gap-2 text-left font-bold text-accent" onClick={() => downloadOriginal(doc)}>
        <Paperclip size={16} className="shrink-0" />Baixar original · {doc.attachment_name}
      </button>
      <p className="text-sm text-muted">O arquivo faz parte do contrato. Guarde-o junto com a cópia em PDF ou DOCX.</p>
    </div>}
    {(!!doc.partners?.length || doc.signed_at) && <section className="grid gap-4 border-t border-line pt-5">
      <h3>Assinaturas</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        {doc.partners?.map((person, index) => <figure key={index} className="contract-signature">
          <img src={person.signature} alt={'Assinatura de ' + person.name} />
          <figcaption><strong>{person.name}</strong><span>Contratado{person.tax_id && ' · CNPJ ' + person.tax_id}</span></figcaption>
        </figure>)}
        {doc.signed_at && <figure className="contract-signature">
          {doc.signature && <img src={doc.signature} alt="Assinatura desenhada" />}
          {doc.signer_name ? <figcaption><strong>{doc.signer_name}</strong><span>Contratante · {doc.signer_email}</span>
            <span className="flex items-center gap-1.5 text-[var(--green)]"><CheckCheck size={15} />Aceite em {dateTime(doc.signed_at)}</span></figcaption>
            : <figcaption><strong>Assinatura externa</strong><span>Assinado em {date(doc.signed_at)}. Confira o arquivo original.</span></figcaption>}
        </figure>}
      </div>
    </section>}
    <small className="text-subtle">Documento {doc.id}</small>
  </Panel>;
}
