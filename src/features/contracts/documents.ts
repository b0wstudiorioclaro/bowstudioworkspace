import logo from '@/assets/logos/logotipo-bow.svg';
import { downloadBlob } from '@/utils/csv';
import { date, dateTime, money } from '@/utils/format';
import type { ContractText, Signature } from '@/types';
import { parseBody } from './templates';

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

/** Quadro do topo: o mesmo na tela, no PDF e no DOCX. O primeiro item é o valor. */
export function summary(doc: DocumentCopy): Array<[label: string, value: string]> {
  const items: Array<[string, string | undefined | false | null]> = [
    [doc.kind === 'servico' ? 'Valor mensal' : 'Valor total', money(doc.contract_value)],
    ['Entrada', !!doc.details?.entry && money(doc.details.entry)],
    ['Prazo da primeira versão', doc.kind === 'projeto' && doc.details?.days && 'Até ' + doc.details.days + ' dias corridos'],
    ['Duração', doc.kind === 'servico' && doc.details?.months && doc.details.months + ' meses'],
    ['Pagamento', doc.payment_method],
    ['Vigência até', doc.expires_at && date(doc.expires_at)]
  ];
  return items.filter((item): item is [string, string] => !!item[1]);
}

/** Logotipo em tinta escura: PDF e DOCX não aceitam o SVG claro usado no app. */
async function brandMark() {
  try {
    const image = new Image();
    image.src = logo;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 707; canvas.height = 244;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(image, 0, 0, 707, 244);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#211D20';
    ctx.fillRect(0, 0, 707, 244);
    return canvas.toDataURL('image/png');
  } catch { return null; }
}

interface SignatureBlock { image: string | null; name: string; lines: string[] }
/** O que os dois formatos mostram, na mesma ordem. */
async function content(doc: DocumentCopy) {
  const notes: string[] = [];
  if (doc.attachment_name) notes.push('Anexo integrante: ' + doc.attachment_name + ' (arquivo original em separado)');
  if (doc.attachment_data) {
    const digest = await crypto.subtle.digest('SHA-256', decode(doc.attachment_data));
    notes.push('SHA-256 do arquivo: ' + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join(''));
  }
  const signatures: SignatureBlock[] = (doc.partners ?? []).map(person => ({ image: person.signature, name: person.name, lines: ['Contratado' + (person.tax_id ? ' — CNPJ: ' + person.tax_id : '')] }));
  if (doc.signed_at && doc.signer_name) signatures.push({ image: doc.signature ?? null, name: doc.signer_name, lines: ['Contratante — ' + doc.signer_email,
    'Aceite eletrônico em ' + dateTime(doc.signed_at), new Date(doc.signed_at).toISOString()] });
  else if (doc.signed_at) notes.push('Assinatura externa em ' + date(doc.signed_at) + '. Consulte o arquivo original.');
  else signatures.push({ image: null, name: doc.client_name, lines: ['Contratante — assinatura pendente'] });
  notes.push('Documento ' + doc.id);
  return { blocks: doc.body ? parseBody(doc.body) : [], notes, signatures, mark: await brandMark(), year: 'CONTRATO / ' + new Date(doc.signed_at || Date.now()).getFullYear() };
}

const INK = '#211D20', SOFT = '#6A646B', BRAND = '#C0301A';

async function buildDocx(doc: DocumentCopy) {
  const { AlignmentType, BorderStyle, Document, Footer, ImageRun, Packer, PageNumber, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } = await import('docx');
  const { blocks, notes, signatures, mark, year } = await content(doc);
  const run = (text: string, size = 20, options: { bold?: boolean; color?: string } = {}) => new TextRun({ text, size, font: 'Arial', bold: options.bold, color: (options.color ?? INK).slice(1) });
  const line = { style: BorderStyle.SINGLE, size: 4, color: 'D8D3D6' }, none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const children: Array<InstanceType<typeof Paragraph> | InstanceType<typeof Table>> = [];
  if (mark) children.push(new Paragraph({ alignment: AlignmentType.RIGHT, children: [new ImageRun({ type: 'png', data: decode(mark.split(',')[1]), transformation: { width: 116, height: 40 } })] }));
  children.push(new Paragraph({ children: [run(year, 18, { bold: true, color: BRAND })] }),
    new Paragraph({ spacing: { before: 80 }, children: [run('CONTRATO DE PRESTAÇÃO DE SERVIÇOS', 32, { bold: true })] }),
    new Paragraph({ spacing: { before: 60, after: 240 }, children: [run(doc.title, 22, { color: SOFT })] }),
    new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, columnWidths: [3000, 6638], rows: summary(doc).map(([label, value]) => new TableRow({ children: [label, value].map((text, index) => new TableCell({
      width: { size: index ? 6638 : 3000, type: WidthType.DXA }, margins: { top: 90, bottom: 90, left: 120, right: 120 }, borders: { top: line, bottom: line, left: none, right: none },
      children: [new Paragraph({ children: [run(text, 19, index ? { bold: true } : { color: SOFT })] })] })) })) }),
    new Paragraph({ children: [] }));
  for (const block of blocks) children.push(block.kind === 'heading'
    ? new Paragraph({ keepNext: true, spacing: { before: 280, after: 120 }, children: [run(block.text, 22, { bold: true, color: BRAND })] })
    : new Paragraph({ spacing: { after: 130, line: 290 }, children: [...(block.label ? [run(block.label + ' ', 20, { bold: true })] : []), run(block.text)] }));
  children.push(new Paragraph({ keepNext: true, spacing: { before: 400, after: 160 }, children: [run('ASSINATURAS', 22, { bold: true, color: BRAND })] }));
  for (const item of signatures) {
    if (item.image) children.push(new Paragraph({ keepNext: true, spacing: { before: 200 }, children: [new ImageRun({ type: 'png', data: decode(item.image.split(',')[1]), transformation: { width: 200, height: 60 } })] }));
    children.push(new Paragraph({ keepNext: true, spacing: { before: item.image ? 0 : 700 }, border: { top: { ...line, color: '211D20', space: 4 } }, children: [run(item.name, 20, { bold: true })] }),
      ...item.lines.map(text => new Paragraph({ children: [run(text, 18, { color: SOFT })] })));
  }
  children.push(...notes.map((text, index) => new Paragraph({ spacing: { before: index ? 0 : 400 }, children: [run(text, 15, { color: SOFT })] })));
  const footer = new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ children: [PageNumber.CURRENT, ' / ', PageNumber.TOTAL_PAGES], size: 16, font: 'Arial', color: SOFT.slice(1) })] })] });
  return Packer.toBlob(new Document({ title: doc.title, creator: doc.company_name, sections: [{ properties: { page: { margin: { top: 1000, bottom: 1000, left: 1134, right: 1134 } } }, footers: { default: footer }, children }] }));
}

async function buildPdf(doc: DocumentCopy) {
  const { jsPDF } = await import('jspdf');
  const { blocks, notes, signatures, mark, year } = await content(doc);
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  pdf.setProperties({ title: doc.title, author: doc.company_name });
  const LEFT = 20, WIDTH = 170, BOTTOM = 272;
  const font = (size: number, color = INK, bold = false) => pdf.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size).setTextColor(color);
  const clean = (text: string) => text.replace(/[\u00a0\u202f]/g, ' ');
  const split = (text: string, width: number) => pdf.splitTextToSize(clean(text), width) as string[];
  let y = 24;
  const room = (height: number) => { if (y + height > BOTTOM) { pdf.addPage(); y = 24; } };
  const write = (text: string, size: number, color = INK, bold = false, gap = 3) => {
    font(size, color, bold);
    const step = size * .5;
    for (const part of split(text, WIDTH)) { room(step); font(size, color, bold).text(part, LEFT, y); y += step; }
    y += gap;
  };
  if (mark) pdf.addImage(mark, 'PNG', 158, 14, 32, 11.04);
  write(year, 9, BRAND, true, 6);
  write('CONTRATO DE PRESTAÇÃO DE SERVIÇOS', 17, INK, true, 1);
  write(doc.title, 11, SOFT, false, 4);

  // Quadro de valores, até três por linha.
  const cells = summary(doc), columns = cells.length === 4 ? 2 : Math.min(3, cells.length), width = WIDTH / columns;
  for (let start = 0; start < cells.length; start += columns) {
    const row = cells.slice(start, start + columns);
    font(10, INK, true);
    const lines = row.map(([, value]) => split(value, width - 6));
    const height = 12 + Math.max(...lines.map(item => item.length)) * 5;
    row.forEach(([label], index) => {
      pdf.setDrawColor('#D8D3D6').setLineWidth(.2).rect(LEFT + index * width, y, width, height);
      font(7.5, SOFT, true).text(label.toUpperCase(), LEFT + index * width + 3, y + 6);
      font(10, INK, true).text(lines[index], LEFT + index * width + 3, y + 12);
    });
    y += height;
  }
  y += 9;

  for (const block of blocks) {
    if (block.kind === 'heading') {
      y += 3; room(block.text.startsWith('ANEXO') ? 60 : 22);
      write(block.text, 11, BRAND, true, 2);
      continue;
    }
    // Rótulo em negrito na primeira linha; o restante volta para a margem.
    font(10, INK, true);
    const label = block.label ? clean(block.label) + ' ' : '', indent = label ? pdf.getTextWidth(label) + .6 : 0;
    font(10);
    const lines: string[] = [''];
    for (const word of clean(block.text).split(' ')) {
      const last = lines[lines.length - 1], next = last ? last + ' ' + word : word;
      if (last && pdf.getTextWidth(next) > WIDTH - (lines.length === 1 ? indent : 0)) lines.push(word);
      else lines[lines.length - 1] = next;
    }
    lines.flatMap(item => pdf.getTextWidth(item) > WIDTH ? split(item, WIDTH) : [item]).forEach((part, index) => {
      room(index ? 5 : 10);
      if (!index && label) font(10, INK, true).text(label, LEFT, y);
      font(10).text(part, LEFT + (index ? 0 : indent), y);
      y += 5;
    });
    y += 2;
  }

  y += 5; room(52);
  write('ASSINATURAS', 11, BRAND, true, 2);
  const half = WIDTH / 2;
  for (let start = 0; start < signatures.length; start += 2) {
    room(44);
    signatures.slice(start, start + 2).forEach((item, index) => {
      const x = LEFT + index * half;
      if (item.image) pdf.addImage(item.image, 'PNG', x + 2, y, 60, 18, undefined, 'FAST');
      pdf.setDrawColor(INK).setLineWidth(.3).line(x, y + 20, x + half - 8, y + 20);
      font(10, INK, true);
      const name = split(item.name, half - 8);
      pdf.text(name, x, y + 25);
      font(8, SOFT).text(item.lines.flatMap(text => split(text, half - 8)), x, y + 25 + name.length * 4.6);
    });
    y += 46;
  }
  for (const text of notes) write(text, 7.5, SOFT, false, 0);

  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    font(7.5, SOFT).text(doc.id, LEFT, 285).text(page + ' / ' + pages, LEFT + WIDTH, 285, { align: 'right' });
  }
  return pdf.output('blob');
}

export async function exportContract(doc: DocumentCopy, format: 'PDF' | 'DOCX') {
  const name = doc.title.replace(/[\\/:*?"<>|]/g, '-');
  if (format === 'DOCX') downloadBlob(name + '.docx', await buildDocx(doc));
  else downloadBlob(name + '.pdf', await buildPdf(doc));
}
