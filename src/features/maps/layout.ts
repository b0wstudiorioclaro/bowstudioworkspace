import type { MindNode, NodeColor } from '@/types';

export const tones: Record<NodeColor, string> = {
  neutral: 'Neutro', blue: 'Azul', purple: 'Roxo', orange: 'Laranja', pink: 'Rosa', green: 'Verde'
};
export const nodeColor = (color: NodeColor) => color === 'neutral' ? 'var(--muted)' : 'var(--' + color + ')';

export interface Box { x: number; y: number; width: number; height: number }
export interface Placement extends Box { node: MindNode; depth: number; lines: string[]; children: number }
export type Side = 'left' | 'right' | 'top' | 'bottom';
export interface Offset { offset_x: number; offset_y: number }
const margin = 36;
const rowGap = 24;
const columnGap = 64;
const LIMIT = 100000;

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

function measure(title: string, depth: number, children: number) {
  const lines = wrap(title);
  const longest = Math.max(...lines.map(line => [...line].reduce((width, c) => width + (/[MW@%\p{Extended_Pictographic}]/u.test(c) ? 14 : /[A-Z]/.test(c) ? 11 : 8.4), 0)));
  return { lines, width: Math.max(depth ? 92 : 128, Math.ceil(longest) + 44 + (children ? 32 : 0)), height: (depth ? 44 : 52) + (lines.length - 1) * 20 };
}

export const center = (box: Box) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

/** Posição a gravar quando o bloco vai para `to`, medida a partir do pai (ou da mesa, na raiz). */
export function offsetFrom(parent: Box | undefined, to: { x: number; y: number }): Offset {
  const from = parent ? center(parent) : { x: 0, y: 0 };
  const fit = (value: number) => Math.max(-LIMIT, Math.min(LIMIT, Math.round(value)));
  return { offset_x: fit(to.x - from.x), offset_y: fit(to.y - from.y) };
}

/** Lado de cada bloco por onde a ligação passa. */
export function joint(from: Box, to: Box): [from: Side, to: Side] {
  const right = to.x - (from.x + from.width), left = from.x - (to.x + to.width);
  if (Math.max(right, left) >= 16) return right > left ? ['right', 'left'] : ['left', 'right'];
  return center(to).y >= center(from).y ? ['bottom', 'top'] : ['top', 'bottom'];
}

/** Curva entre dois blocos, saindo do lado que estiver de frente para o outro. */
export function wire(from: Box, to: Box) {
  const a = center(from), b = center(to);
  const [side] = joint(from, to);
  if (side === 'left' || side === 'right') {
    const x1 = side === 'right' ? from.x + from.width : from.x, x2 = side === 'right' ? to.x : to.x + to.width;
    const middle = (x1 + x2) / 2;
    return `M${x1} ${a.y} C${middle} ${a.y} ${middle} ${b.y} ${x2} ${b.y}`;
  }
  const below = side === 'bottom';
  const y1 = below ? from.y + from.height : from.y, y2 = below ? to.y : to.y + to.height;
  const middle = (y1 + y2) / 2;
  return `M${a.x} ${y1} C${a.x} ${middle} ${b.x} ${middle} ${b.x} ${y2}`;
}

/**
 * Posiciona os tópicos a partir do centro da raiz, em pré-ordem (a ordem da apresentação).
 * Quem tem posição própria fica onde foi solto; os demais se distribuem ao lado do pai, para o lado em que o ramo cresce.
 */
export function layoutTree(nodes: MindNode[], hidden: ReadonlySet<string> = new Set()) {
  const byParent = new Map<string | null, MindNode[]>();
  for (const node of nodes) {
    if (!byParent.has(node.parent_id)) byParent.set(node.parent_id, []);
    byParent.get(node.parent_id)!.push(node);
  }
  const items: Placement[] = [];
  const links: Array<{ from: Placement; to: Placement }> = [];
  const spans = new Map<string, number>();
  const free = (node: MindNode) => node.offset_x != null && node.offset_y != null;
  const shown = (node: MindNode) => hidden.has(node.id) ? [] : byParent.get(node.id) || [];
  // Altura que cada ramo reserva para os filhos que seguem a organização automática.
  const span = (node: MindNode, depth: number): number => {
    const known = spans.get(node.id);
    if (known !== undefined) return known;
    spans.set(node.id, 0);
    const { height } = measure(node.title, depth, byParent.get(node.id)?.length || 0);
    const children = shown(node).reduce((sum, child) => { const size = span(child, depth + 1); return free(child) ? sum : sum + size + rowGap; }, -rowGap);
    const total = Math.max(height, children);
    spans.set(node.id, total);
    return total;
  };
  const seen = new Set<string>();
  const place = (node: MindNode, depth: number, side: number, at: (width: number) => { x: number; y: number }, parent?: Placement) => {
    if (seen.has(node.id)) return;
    seen.add(node.id);
    const children = byParent.get(node.id)?.length || 0;
    const { lines, width, height } = measure(node.title, depth, children);
    const middle = at(width);
    const item: Placement = { node, x: middle.x - width / 2, y: middle.y - height / 2, width, height, depth, lines, children };
    items.push(item);
    if (parent) links.push({ from: parent, to: item });
    const automatic = shown(node).filter(child => !free(child));
    let top = middle.y - (automatic.reduce((sum, child) => sum + span(child, depth + 1) + rowGap, -rowGap)) / 2;
    for (const child of shown(node)) {
      if (free(child)) {
        const x = middle.x + child.offset_x!, y = middle.y + child.offset_y!;
        place(child, depth + 1, child.offset_x! < 0 ? -1 : 1, () => ({ x, y }), item);
      } else {
        const size = span(child, depth + 1), y = top + size / 2;
        top += size + rowGap;
        place(child, depth + 1, side, own => ({ x: middle.x + side * (width / 2 + columnGap + own / 2), y }), item);
      }
    }
  };
  const root = byParent.get(null)?.[0];
  if (root) place(root, 0, 1, () => ({ x: root.offset_x ?? 0, y: root.offset_y ?? 0 }));
  const left = Math.min(...items.map(item => item.x), Infinity), top = Math.min(...items.map(item => item.y), Infinity);
  const right = Math.max(...items.map(item => item.x + item.width), -Infinity), bottom = Math.max(...items.map(item => item.y + item.height), -Infinity);
  if (!items.length) return { items, links, x: 0, y: 0, width: margin * 2, height: margin * 2 };
  return { items, links, x: left - margin, y: top - margin, width: right - left + margin * 2, height: bottom - top + margin * 2 };
}

export type Tree = ReturnType<typeof layoutTree>;

/** Tópico e todos os seus descendentes visíveis. */
export function branch(tree: Tree, id: string) {
  const ids = new Set([id]);
  for (const { from, to } of tree.links) if (ids.has(from.node.id)) ids.add(to.node.id);
  return ids;
}

const touches = (a: Box, b: Box, gap: number) =>
  a.x < b.x + b.width + gap && b.x < a.x + a.width + gap && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;

/** Lados de cada tópico que ainda não têm ligação. */
export function freeSides(tree: Tree) {
  const sides = new Map(tree.items.map(item => [item.node.id, new Set<Side>(['top', 'right', 'bottom', 'left'])]));
  for (const { from, to } of tree.links) {
    const [a, b] = joint(from, to);
    sides.get(from.node.id)?.delete(a);
    sides.get(to.node.id)?.delete(b);
  }
  return sides;
}

/** Lugar livre para um tópico novo no lado escolhido, ou quando o automático cairia sobre blocos que já estão na mesa. */
export function freeSpot(nodes: MindNode[], added: MindNode, hidden: ReadonlySet<string> = new Set(), wanted?: Side): Offset | null {
  const before = layoutTree(nodes, hidden);
  const after = layoutTree([...nodes, added], hidden);
  const old = new Map(before.items.map(item => [item.node.id, item]));
  const changed = after.items.filter(item => { const was = old.get(item.node.id); return !was || was.x !== item.x || was.y !== item.y; });
  const parent = after.items.find(item => item.node.id === added.parent_id);
  const self = after.items.find(item => item.node.id === added.id);
  if (!parent || !self) return null;
  const natural: Side = self.x < parent.x ? 'left' : 'right';
  const side = wanted ?? natural;
  if (side === natural && !changed.some(item => after.items.some(other => other !== item && touches(item, other, 8)))) return null;
  const vertical = side === 'top' || side === 'bottom';
  const sign = side === 'left' || side === 'top' ? -1 : 1;
  const middle = center(parent);
  for (let step = 0; step < 2000; step++) {
    // Procura a vaga deslizando ao longo do lado escolhido, do centro para as pontas.
    const along = Math.ceil(step / 2) * 16 * (step % 2 ? 1 : -1);
    const x = middle.x + (vertical ? along : sign * (parent.width / 2 + columnGap + self.width / 2));
    const y = middle.y + (vertical ? sign * (parent.height / 2 + columnGap + self.height / 2) : along);
    const box = { x: x - self.width / 2, y: y - self.height / 2, width: self.width, height: self.height };
    if (!before.items.some(item => touches(box, item, 14))) return offsetFrom(parent, { x, y });
  }
  return null;
}
