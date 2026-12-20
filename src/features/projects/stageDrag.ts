/** Posição e altura de um bloco dentro da lista, em px, sem contar transformações. */
export interface Box { top: number; height: number }

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/** Índice em que o bloco cai: ele toma o lugar do vizinho quando sua borda passa do meio dele. */
export function dropIndex(boxes: Box[], from: number, top: number): number {
  const bottom = top + boxes[from].height;
  let to = from;
  while (to < boxes.length - 1 && bottom > boxes[to + 1].top + boxes[to + 1].height / 2) to++;
  if (to === from) while (to > 0 && top < boxes[to - 1].top + boxes[to - 1].height / 2) to--;
  return to;
}

/** Quanto o vizinho desliza para abrir espaço para o bloco arrastado. */
export function shiftOf(index: number, from: number, to: number, span: number): number {
  if (index > from && index <= to) return -span;
  if (index < from && index >= to) return span;
  return 0;
}

/** Topo da vaga que o bloco vai ocupar ao ser solto. */
export function slotTop(boxes: Box[], from: number, to: number): number {
  if (to <= from) return boxes[to].top;
  return boxes[to].top + boxes[to].height - boxes[from].height;
}
