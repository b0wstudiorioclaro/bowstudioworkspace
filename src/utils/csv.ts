/** Exporta CSV (separador ;) com proteção contra fórmulas no Excel. */
export function downloadCsv(name: string, rows: Array<Array<string | number | null | undefined>>) {
  const body = rows.map(row => row.map(value => {
    const text = String(value ?? '');
    const safe = typeof value !== 'number' && /^[\s]*[=+@-]/.test(text) ? `'${text}` : text;
    return `"${safe.replace(/"/g, '""')}"`;
  }).join(';')).join('\r\n');
  downloadBlob(name, new Blob(['﻿' + body], { type: 'text/csv;charset=utf-8' }));
}

export function downloadBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
