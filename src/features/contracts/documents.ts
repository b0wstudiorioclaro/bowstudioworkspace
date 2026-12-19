import { downloadBlob } from '@/utils/csv';
import { date, dateTime, money } from '@/utils/format';
import type { ContractText, Signature } from '@/types';

export type DocumentCopy = ContractText & Partial<Signature>;
const decode = (data: string) => Uint8Array.from(atob(data), char => char.charCodeAt(0));

export async function readOriginal(file: File) {
  if (file.size > 5 * 1024 * 1024 || file.name.length > 255) throw new Error('Use um arquivo de até 5 MB e nome de até 255 caracteres.');
  const encoded = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
    reader.readAsDataURL(file);
  });
  if (!(/\.pdf$/i.test(file.name) && encoded.startsWith('JVBERi0')) && !(/\.docx$/i.test(file.name) && encoded.startsWith('UEsDB'))) {
    throw new Error('Escolha um PDF ou DOCX válido.');
  }
  return { attachment_name: file.name, attachment_data: encoded };
}

export function downloadOriginal(doc: ContractText) {
  if (!doc.attachment_data || !doc.attachment_name) return;
  const type = /\.pdf$/i.test(doc.attachment_name) ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  downloadBlob(doc.attachment_name, new Blob([decode(doc.attachment_data)], { type }));
}

async function content(doc: DocumentCopy) {
  const blocks = [
    { text: doc.company_name, kind: 'brand' },
    { text: doc.title, kind: 'title' },
    { text: 'Contratante · ' + doc.client_name },
    { text: 'Valor · ' + money(doc.contract_value) },
    ...(doc.payment_method ? [{ text: 'Pagamento · ' + doc.payment_method }] : []),
    ...(doc.expires_at ? [{ text: 'Vigência até ' + date(doc.expires_at) }] : []),
    ...(doc.body ? [{ text: 'Condições do contrato', kind: 'heading' }, { text: doc.body }] : []),
    ...(doc.attachment_name ? [{ text: 'Anexo integrante · ' + doc.attachment_name + ' (arquivo original em separado)' }] : [])
  ];
  if (doc.attachment_data) {
    const digest = await crypto.subtle.digest('SHA-256', decode(doc.attachment_data));
    const fingerprint = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    blocks.push({ text: 'SHA-256 do arquivo · ' + fingerprint, kind: 'meta' });
  }
  blocks.push({ text: 'Documento ' + doc.id, kind: 'meta' });
  if (doc.signed_at && doc.signer_name) blocks.push({ text: 'Assinatura eletrônica', kind: 'heading' },
    { text: doc.signer_name + ' · ' + doc.signer_email },
    { text: 'Aceite registrado em ' + dateTime(doc.signed_at) + ' (' + new Date(doc.signed_at).toISOString() + ')' });
  else if (doc.signed_at) blocks.push({ text: 'Assinatura externa em ' + date(doc.signed_at) + ' · Consulte o arquivo original.' });
  else blocks.push({ text: 'Documento sem assinatura', kind: 'meta' });
  return blocks;
}

export async function exportContract(doc: DocumentCopy, format: 'PDF' | 'DOCX') {
  const name = doc.title.replace(/[\\/:*?"<>|]/g, '-');
  const blocks = await content(doc);
  if (format === 'DOCX') {
    const { Document, Paragraph, TextRun, ImageRun, Packer } = await import('docx');
    const children = blocks.flatMap(({ text, kind }) => text.split('\n').map(line => new Paragraph({
      spacing: { before: kind === 'heading' ? 260 : 0, after: 140 },
      children: [new TextRun({ text: line, bold: !!kind, size: kind === 'title' ? 44 : kind === 'heading' ? 30 : 22,
        color: kind === 'brand' ? 'C0301A' : '211D20', font: 'Arial' })]
    })));
    if (doc.signature) children.push(new Paragraph({ children: [new ImageRun({ type: 'png',
      data: decode(doc.signature.split(',')[1]), transformation: { width: 260, height: 78 } })] }));
    const output = new Document({ title: doc.title, creator: doc.company_name, sections: [{ children }] });
    downloadBlob(name + '.docx', await Packer.toBlob(output));
    return;
  }
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  pdf.setProperties({ title: doc.title, author: doc.company_name });
  let y = 0;
  const page = () => {
    pdf.setDrawColor(255, 66, 42).setLineWidth(1).line(20, 17, 190, 17);
    pdf.setFontSize(9).setTextColor(95, 90, 96).text(doc.id + '   /   ' + pdf.getNumberOfPages(), 20, 284);
    y = 30;
  };
  page();
  for (const { text, kind } of blocks) {
    const size = kind === 'title' ? 22 : kind === 'heading' ? 14 : kind === 'meta' ? 9 : 11;
    const step = size * .5;
    if (kind === 'heading') y += 4;
    pdf.setFont('helvetica', kind ? 'bold' : 'normal').setFontSize(size);
    const lines = pdf.splitTextToSize(text.replaceAll('\u00a0', ' '), 170) as string[];
    for (const line of lines) {
      if (y + step > 274) { pdf.addPage(); page(); }
      pdf.setFontSize(size).setTextColor(kind === 'brand' ? '#C0301A' : '#211D20').text(line, 20, y);
      y += step;
    }
    y += 3;
  }
  if (doc.signature) {
    if (y > 244) { pdf.addPage(); page(); }
    pdf.addImage(doc.signature, 'PNG', 20, y, 90, 27);
  }
  downloadBlob(name + '.pdf', pdf.output('blob'));
}
