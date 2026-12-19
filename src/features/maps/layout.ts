import type { MindNode, NodeColor } from '@/types';

export const tones: Record<NodeColor, string> = {
  neutral: 'Neutro', blue: 'Azul', purple: 'Roxo', orange: 'Laranja', pink: 'Rosa', green: 'Verde'
};
export const nodeColor = (color: NodeColor) => color === 'neutral' ? 'var(--muted)' : 'var(--' + color + ')';

export interface Placement {
  node: MindNode; x: number; y: number; width: number; height: number; depth: number; lines: string[]; children: number;
}
const margin = 36;
const rowGap = 24;
const columnGap = 64;

// Mede rótulos sem depender de uma montagem prévia no DOM. Mantém os nomes inteiros na exportação.
function wrap(title: string) {
  const parts: string[] = [];
  let line = '';
  for (const word of title.trim().split(/\s+/u)) {
    if (line && [...line, ...word].length > 20) { parts.push(line); line = ''; }
    const chars = [...word];
    while (chars.length > 21) parts.push(chars.splice(0, 21).join(''));
    line = [line, chars.join('')].filter(Boolean).join(' ');
  }
  return [...parts, line];
}

/** Percurso em pré-ordem para a apresentação. Cada ramo reserva a altura de todos os filhos. */
export function layoutTree(nodes: MindNode[], hidden: ReadonlySet<string> = new Set()) {
  const byParent = new Map<string | null, MindNode[]>();
  for (const node of nodes) {
    if (!byParent.has(node.parent_id)) byParent.set(node.parent_id, []);
    byParent.get(node.parent_id)!.push(node);
  }
  const items: Placement[] = [];
  const links: string[] = [];
  const seen = new Set<string>();
  let right = 0;
  const place = (node: MindNode, x: number, top: number, depth: number): number => {
    if (seen.has(node.id)) return 0;
    seen.add(node.id);
    const children = byParent.get(node.id) || [];
    const lines = wrap(node.title);
    const longest = Math.max(...lines.map(line => [...line].reduce((width, c) => width + (/[MW@%\p{Extended_Pictographic}]/u.test(c) ? 14 : /[A-Z]/.test(c) ? 11 : 8.4), 0)));
    const width = Math.max(depth ? 92 : 128, Math.ceil(longest) + 44 + (children.length ? 32 : 0));
    const height = (depth ? 44 : 52) + (lines.length - 1) * 20;
    const item = { node, x, y: top, width, height, depth, lines, children: children.length };
    items.push(item);
    right = Math.max(right, x + width);
    let span = 0;
    const descendants: Placement[] = [];
    if (!hidden.has(node.id)) for (const child of children) {
      const index = items.length;
      span += place(child, x + width + columnGap, top + span, depth + 1) + rowGap;
      if (items[index]) descendants.push(items[index]);
    }
    span = Math.max(span - rowGap, height);
    item.y = top + (span - height) / 2;
    for (const child of descendants) {
      const y1 = item.y + height / 2, y2 = child.y + child.height / 2;
      const middle = child.x - columnGap / 2;
      links.push('M' + (x + width) + ' ' + y1 + ' C' + middle + ' ' + y1 + ' ' + middle + ' ' + y2 + ' ' + child.x + ' ' + y2);
    }
    return span;
  };
  const root = byParent.get(null)?.[0];
  const height = root ? place(root, margin, margin, 0) : 0;
  return { items, links, width: right + margin, height: height + margin * 2 };
}

export type Tree = ReturnType<typeof layoutTree>;
