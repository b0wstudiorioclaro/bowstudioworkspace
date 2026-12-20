import { downloadBlob } from '@/utils/csv';
import { wire, type Tree } from './layout';

export async function exportMap(title: string, tree: Tree, format: 'png' | 'txt') {
  const name = title.replace(/[\\/:*?"<>|]/g, '-') + '.' + format;
  if (format === 'txt') {
    const outline = tree.items.map(({ node, depth }) => {
      const indent = '  '.repeat(depth);
      return indent + '• ' + node.title + (node.note ? '\n' + indent + '  ' + node.note.replaceAll('\n', '\n' + indent + '  ') : '');
    });
    downloadBlob(name, new Blob([[title, '', ...outline].join('\r\n')], { type: 'text/plain;charset=utf-8' }));
    return;
  }
  await document.fonts.ready;
  const canvas = document.createElement('canvas');
  const height = tree.height + 48;
  const scale = Math.min(2, 8192 / tree.width, 8192 / height, Math.sqrt(16000000 / (tree.width * height)));
  canvas.width = Math.ceil(tree.width * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Não foi possível criar a imagem.');
  const css = getComputedStyle(document.documentElement);
  const color = (token: string) => css.getPropertyValue('--' + token).trim();
  ctx.scale(scale, scale);
  ctx.fillStyle = color('surface-1');
  ctx.fillRect(0, 0, tree.width, height);
  ctx.fillStyle = color('ink'); ctx.font = '600 22px "Clash Display", sans-serif';
  ctx.fillText(title, 32, 40, tree.width - 64);
  ctx.translate(-tree.x, 48 - tree.y);
  ctx.strokeStyle = color('line-strong'); ctx.lineWidth = 2;
  for (const { from, to } of tree.links) ctx.stroke(new Path2D(wire(from, to)));
  ctx.font = '700 14px Satoshi, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const { x, y, width, height, node, lines, depth } of tree.items) {
    const neutral = node.color === 'neutral';
    const tone = neutral ? (depth ? 'line-strong' : 'brand') : node.color;
    ctx.fillStyle = depth ? color('surface-2') : color(tone);
    ctx.beginPath(); ctx.roundRect(x, y, width, height, 18); ctx.fill();
    ctx.strokeStyle = color(tone); ctx.stroke();
    ctx.fillStyle = color(depth ? 'ink' : neutral ? 'on-brand' : 'surface-1');
    lines.forEach((line, index) => ctx.fillText(line, x + width / 2, y + height / 2 + (index - (lines.length - 1) / 2) * 20, width - 24));
  }
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve));
  if (!blob) throw new Error('Não foi possível exportar o mapa.');
  downloadBlob(name, blob);
}
