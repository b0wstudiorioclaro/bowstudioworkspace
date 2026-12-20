import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { ArrowLeft, ArrowRight, CheckSquare, Maximize, Minus, Plus, StickyNote, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import type { MindNode } from '@/types';
import { cn } from '@/utils/format';
import { branch, center, freeSides, nodeColor, wire, type Box, type Placement, type Side, type Tree } from './layout';

export function Preview({ tree }: { tree: Tree }) {
  return <svg aria-hidden className="mind-dots h-40 w-full" viewBox={[tree.x, tree.y, tree.width, tree.height].join(' ')}>
    <g fill="none" stroke="var(--line-strong)" strokeWidth={2}>
      {tree.links.map(({ from, to }) => <path key={to.node.id} d={wire(from, to)} />)}
    </g>
    {tree.items.map(({ node, x, y, width, height, depth, lines }) => <g key={node.id}>
      <rect x={x} y={y} width={width} height={height} rx="18" stroke={depth ? nodeColor(node.color) : 'var(--brand)'}
        fill={!depth ? 'var(--brand)' : node.color === 'neutral' ? 'var(--surface-2)' : 'var(--tone-' + node.color + '-bg)'} />
      {lines.map((line, i) => <text key={i} x={x + width / 2} y={y + height / 2 + 5 + (i - (lines.length - 1) / 2) * 20}
        textAnchor="middle" fontWeight="700" fontSize="14" fill={depth ? 'var(--ink)' : 'var(--on-brand)'}>{line}</text>)}
    </g>)}
  </svg>;
}

interface Camera { x: number; y: number; zoom: number; glide: boolean }
interface Size { width: number; height: number }
interface Point { x: number; y: number }
export interface Typing { id: string; title: string; busy: boolean }

const MIN_ZOOM = .15;
const MAX_ZOOM = 2;
const STEP = 20;
const SIDES: Record<Side, string> = { top: 'acima', right: 'à direita', bottom: 'abaixo', left: 'à esquerda' };
const clampZoom = (value: number) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, value));

/** Aproxima ou afasta mantendo parado o ponto da tela em `at`. */
const zoomAt = (camera: Camera, zoom: number, at: Point, glide: boolean): Camera => {
  const ratio = zoom / camera.zoom;
  return { zoom, x: at.x - (at.x - camera.x) * ratio, y: at.y - (at.y - camera.y) * ratio, glide };
};
const centerOn = (box: Box, size: Size, zoom: number, glide: boolean): Camera => {
  const middle = center(box);
  return { zoom, x: size.width / 2 - middle.x * zoom, y: size.height / 2 - middle.y * zoom, glide };
};
const fit = (tree: Tree, size: Size, glide: boolean) =>
  centerOn(tree, size, clampZoom(Math.min(size.width / tree.width, size.height / tree.height, 1)), glide);
/** Desliza só o necessário para o bloco aparecer inteiro. */
const reveal = (camera: Camera, box: Box, size: Size, glide: boolean): Camera => {
  const shift = (start: number, length: number, room: number) => {
    const pad = Math.min(24, Math.max(0, (room - length) / 2));
    if (length > room) return (room - length) / 2 - start;
    return Math.max(pad - start, Math.min(0, room - pad - start - length));
  };
  const dx = shift(box.x * camera.zoom + camera.x, box.width * camera.zoom, size.width);
  const dy = shift(box.y * camera.zoom + camera.y, box.height * camera.zoom, size.height);
  return Math.abs(dx) < 1 && Math.abs(dy) < 1 ? camera : { ...camera, x: camera.x + dx, y: camera.y + dy, glide };
};

function TopicInput({ typing, lines, onChange, onEnd }: {
  typing: Typing; lines: number; onChange: (title: string) => void; onEnd: (save: boolean) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); ref.current?.select(); }, []);
  return <textarea ref={ref} className="mind-input" aria-label="Nome do tópico" placeholder="Escreva…" rows={lines} maxLength={120} spellCheck
    enterKeyHint="done" value={typing.title} readOnly={typing.busy} onChange={e => onChange(e.target.value.replace(/\s*\n\s*/g, ' '))}
    onBlur={() => onEnd(true)}
    onKeyDown={e => {
      e.stopPropagation();
      if (e.nativeEvent.isComposing) return;
      if (e.key === 'Enter') { e.preventDefault(); onEnd(true); }
      if (e.key === 'Escape') { e.preventDefault(); onEnd(false); }
    }} />;
}

interface CanvasProps {
  tree: Tree; active: string; choose: (id: string) => void; hidden?: Set<string>; linked?: Set<string>;
  toggle?: (id: string) => void; edit?: (node: MindNode) => void; add?: (node: MindNode, side?: Side) => void;
  /** Solta o bloco (e o ramo dele) deslocado em px da mesa. `wait` agrupa os toques repetidos no teclado. */
  move?: (id: string, dx: number, dy: number, wait?: number) => void;
  typing?: Typing; onType?: (title: string) => void; onTyped?: (save: boolean) => void;
  /** Centraliza sempre o tópico ativo (modo aula). */
  follow?: boolean;
}

/** Mesa livre: arraste o fundo para navegar, os blocos para mover e use Ctrl + rolagem (ou pinça) para o zoom. */
export function MapCanvas({ tree, active, choose, hidden, linked, toggle, edit, add, move, typing, onType, onTyped, follow = false }: CanvasProps) {
  const hint = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<{ kind: 'press' | 'pan' | 'node' | 'pinch'; at: Point; camera: Camera; id?: string; spread: number } | null>(null);
  const dragged = useRef(false);
  const seen = useRef<Size>({ width: 0, height: 0 });
  const refocus = useRef(false);
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, zoom: 1, glide: false });
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  const [moving, setMoving] = useState<{ id: string; ids: Set<string>; dx: number; dy: number } | null>(null);
  const { zoom } = camera;
  const item = tree.items.find(row => row.node.id === active);
  const latest = useRef({ tree, size, camera });
  useLayoutEffect(() => { latest.current = { tree, size, camera }; });

  useLayoutEffect(() => {
    const box = viewport.current;
    if (!box) return;
    const observer = new ResizeObserver(() => setSize({ width: box.clientWidth, height: box.clientHeight }));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  // Abre com o mapa centralizado e, depois, mantém o tópico ativo à vista quando ele muda, cresce ou a janela é redimensionada.
  const { x = 0, y = 0, width = 0, height = 0 } = item ?? {};
  useLayoutEffect(() => {
    if (!size.width || !width) return;
    const last = seen.current;
    seen.current = size;
    const box = { x, y, width, height };
    const resized = last.width !== size.width || last.height !== size.height;
    setCamera(current => {
      if (follow) return centerOn(box, size, current.zoom, !resized);
      if (!last.width) {
        const { tree: map } = latest.current;
        const whole = map.width <= size.width && map.height <= size.height;
        return reveal(centerOn(whole ? map : box, size, 1, false), box, size, false);
      }
      const kept = resized ? { ...current, x: current.x + (size.width - last.width) / 2, y: current.y + (size.height - last.height) / 2, glide: false } : current;
      return reveal(kept, box, size, !resized);
    });
  }, [active, x, y, width, height, size, follow]);

  // Ctrl + rolagem aproxima no cursor. A rolagem comum percorre o mapa e, no fim dele, volta a rolar a página.
  useEffect(() => {
    const box = viewport.current;
    const wheel = (e: WheelEvent) => {
      const { tree: map, size: room, camera: now } = latest.current;
      const unit = e.deltaMode === 1 ? 16 : 1;
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const rect = box!.getBoundingClientRect();
        const factor = Math.exp(-Math.max(-60, Math.min(60, e.deltaY * unit)) * .006);
        setCamera(current => zoomAt(current, clampZoom(current.zoom * factor), { x: e.clientX - rect.left, y: e.clientY - rect.top }, false));
        return;
      }
      const limit = (delta: number, start: number, length: number, space: number) =>
        delta > 0 ? Math.min(delta, Math.max(0, start + length - space)) : Math.max(delta, Math.min(0, start));
      const dx = limit((e.shiftKey ? e.deltaY : e.deltaX) * unit, map.x * now.zoom + now.x, map.width * now.zoom, room.width);
      const dy = limit((e.shiftKey ? 0 : e.deltaY) * unit, map.y * now.zoom + now.y, map.height * now.zoom, room.height);
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      e.preventDefault();
      setCamera(current => ({ ...current, x: current.x - dx, y: current.y - dy, glide: false }));
    };
    box?.addEventListener('wheel', wheel, { passive: false });
    return () => box?.removeEventListener('wheel', wheel);
  }, []);

  const lifting = !!moving;
  useEffect(() => {
    if (!lifting) return;
    const cancel = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); gesture.current = null; setMoving(null); } };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, [lifting]);

  // Ao terminar de escrever pelo teclado, o foco volta para o bloco.
  const typingId = typing?.id;
  useEffect(() => {
    if (typingId || !refocus.current) return;
    refocus.current = false;
    viewport.current?.querySelector<HTMLButtonElement>('[data-topic="' + active + '"]')?.focus({ preventScroll: true });
  }, [typingId, active]);

  const local = (point: Point) => {
    const rect = viewport.current!.getBoundingClientRect();
    return { x: point.x - rect.left, y: point.y - rect.top };
  };
  const pinch = () => {
    const [a, b] = [...pointers.current.values()];
    return { at: local({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }), spread: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  };
  const begin = (e: PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if ((e.pointerType === 'mouse' && e.button !== 0) || target.closest('textarea')) return;
    if (e.isPrimary) pointers.current.clear();
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) {
      dragged.current = false;
      const id = move && target.closest<HTMLElement>('[data-node]')?.dataset.node;
      gesture.current = { kind: 'press', at: { x: e.clientX, y: e.clientY }, camera, id: id || undefined, spread: 1 };
    } else if (pointers.current.size === 2) {
      dragged.current = true;
      setMoving(null);
      gesture.current = { kind: 'pinch', camera, ...pinch() };
    }
  };
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    const state = gesture.current;
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!state) return;
    if (state.kind === 'pinch') {
      if (pointers.current.size < 2) return;
      const { at, spread } = pinch();
      const next = zoomAt(state.camera, clampZoom(state.camera.zoom * spread / state.spread), state.at, false);
      setCamera({ ...next, x: next.x + at.x - state.at.x, y: next.y + at.y - state.at.y });
      return;
    }
    const dx = e.clientX - state.at.x, dy = e.clientY - state.at.y;
    if (state.kind === 'press') {
      if (Math.hypot(dx, dy) < (e.pointerType === 'mouse' ? 4 : 8)) return;
      state.kind = state.id ? 'node' : 'pan';
      dragged.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      if (state.id) choose(state.id);
    }
    if (state.kind === 'node' && state.id) {
      const id = state.id;
      setMoving(current => ({ id, ids: current?.ids ?? branch(tree, id), dx: dx / zoom, dy: dy / zoom }));
    } else setCamera({ ...state.camera, x: state.camera.x + dx, y: state.camera.y + dy, glide: false });
  };
  const end = (e: PointerEvent<HTMLDivElement>, drop: boolean) => {
    if (!pointers.current.delete(e.pointerId)) return;
    const state = gesture.current;
    gesture.current = null;
    setMoving(null);
    if (drop && state?.kind === 'node' && state.id) move?.(state.id, (e.clientX - state.at.x) / zoom, (e.clientY - state.at.y) / zoom);
  };

  const keyboard = (e: KeyboardEvent, node: MindNode, index: number) => {
    if (e.key === 'F2' && edit) { e.preventDefault(); edit(node); return; }
    if ((e.key === 'Insert' || e.key === '+') && add) { e.preventDefault(); add(node); return; }
    if (!toggle || !e.key.startsWith('Arrow')) return;
    e.preventDefault();
    if (e.shiftKey && move) {
      choose(node.id);
      move(node.id, e.key === 'ArrowLeft' ? -STEP : e.key === 'ArrowRight' ? STEP : 0, e.key === 'ArrowUp' ? -STEP : e.key === 'ArrowDown' ? STEP : 0, 400);
      return;
    }
    const next = e.key === 'ArrowLeft' ? node.parent_id
      : e.key === 'ArrowRight' ? tree.items.find(row => row.node.parent_id === node.id)?.node.id
      : tree.items[index + (e.key === 'ArrowUp' ? -1 : 1)]?.node.id;
    if (next) {
      choose(next);
      viewport.current?.querySelector<HTMLButtonElement>('[data-topic="' + next + '"]')?.focus({ preventScroll: true });
    }
  };
  const shifted = <T extends Placement>(row: T): T => moving?.ids.has(row.node.id) ? { ...row, x: row.x + moving.dx, y: row.y + moving.dy } : row;
  const sides = add ? freeSides(tree) : null;
  const middle = { x: size.width / 2, y: size.height / 2 };
  let grid = 20 * zoom;
  while (grid < 14) grid *= 2;

  return <div className={cn('mind-stage mind-dots', camera.glide && 'is-gliding')}
    style={{ backgroundPosition: `${camera.x}px ${camera.y}px, 0 0`, backgroundSize: `${grid}px ${grid}px, auto` }}>
    <div className={cn('mind-viewport', moving && 'is-dragging')} ref={viewport} role="group" aria-label="Tópicos do mapa"
      onPointerDown={begin} onPointerMove={drag} onPointerUp={e => end(e, true)} onPointerCancel={e => end(e, false)}
      onMouseDown={e => { if (e.detail > 1 && !(e.target as HTMLElement).closest('textarea')) e.preventDefault(); /* o segundo clique no + não tira o foco do bloco novo */ }}
      onClickCapture={e => { if (dragged.current) { dragged.current = false; e.preventDefault(); e.stopPropagation(); } }}>
      <div className="mind-plane" style={{ transform: `translate(${camera.x}px, ${camera.y}px) scale(${zoom})` }}>
        <svg aria-hidden className="mind-wires" width={1} height={1}>
          {tree.links.map(({ from, to }) => <path key={to.node.id} d={wire(shifted(from), shifted(to))} className={moving?.ids.has(to.node.id) ? 'is-moving' : undefined} />)}
        </svg>
        {tree.items.map((row, index) => {
          const { node, depth, lines, children } = row;
          const at = shifted(row);
          const folded = hidden?.has(node.id);
          const writing = typing?.id === node.id;
          return <div key={node.id} data-node={writing ? undefined : node.id} data-color={node.color}
            className={cn('mind-node', !depth && 'is-root', node.id === active && 'is-selected', move && 'is-movable',
              moving?.ids.has(node.id) && 'is-moving', moving?.id === node.id && 'is-lifted', writing && 'is-writing')}
            style={{ translate: `${at.x}px ${at.y}px`, width: row.width, height: row.height, '--node-color': nodeColor(node.color) } as CSSProperties}>
            {writing ? <TopicInput typing={typing} lines={lines.length} onChange={title => onType?.(title)}
              onEnd={save => { if (viewport.current?.contains(document.activeElement)) refocus.current = true; onTyped?.(save); }} />
              : <button type="button" className="mind-topic" data-topic={node.id} aria-label={node.title} aria-pressed={node.id === active}
                aria-describedby={move ? hint : undefined}
                onClick={() => choose(node.id)} onDoubleClick={() => edit?.(node)} onKeyDown={e => keyboard(e, node, index)}>
                {lines.map((line, i) => <span key={i}>{line}</span>)}
              </button>}
            {!!children && toggle && !writing && <button type="button" className="mind-count" aria-expanded={!folded}
              aria-label={(folded ? 'Expandir ' : 'Recolher ') + node.title} title={folded ? 'Expandir ramo' : 'Recolher ramo'}
              onClick={() => toggle(node.id)}><span>{folded ? '+' + children : children}</span></button>}
            {add && !writing && !moving && [...sides?.get(node.id) ?? []].map(side =>
              <button type="button" key={side} tabIndex={-1} className="mind-add" data-side={side} title="Adicionar tópico"
                aria-label={'Adicionar tópico ' + SIDES[side] + ' de ' + node.title} onClick={() => add(node, side)}><span><Plus size={14} strokeWidth={3} aria-hidden /></span></button>)}
            {(node.note || linked?.has(node.id)) && <span className="mind-flags">
              {node.note && <StickyNote aria-label="Com anotação" size={13} />}{linked?.has(node.id) && <CheckSquare aria-label="Com demanda" size={13} />}
            </span>}
          </div>;
        })}
      </div>
    </div>
    {move && <>
      <p aria-hidden className="mind-hint">Arraste os blocos · Dois cliques para escrever</p>
      <p id={hint} className="sr-only">Arraste ou use Shift com as setas para mover. F2 para escrever o nome.</p>
    </>}
    <div role="group" aria-label="Zoom" className="mind-zoom">
      <Button variant="ghost" iconOnly label="Diminuir zoom" icon={<Minus size={16} />} disabled={zoom <= MIN_ZOOM} onClick={() => setCamera(now => zoomAt(now, clampZoom(now.zoom - .15), middle, true))} />
      <button type="button" className="min-h-10 min-w-12 text-xs font-bold" title="Restaurar zoom" onClick={() => setCamera(now => zoomAt(now, 1, middle, true))}>{Math.round(zoom * 100)}%</button>
      <Button variant="ghost" iconOnly label="Aumentar zoom" icon={<Plus size={16} />} disabled={zoom >= MAX_ZOOM} onClick={() => setCamera(now => zoomAt(now, clampZoom(now.zoom + .15), middle, true))} />
      <Button variant="ghost" iconOnly label="Ajustar à tela" icon={<Maximize size={16} />} onClick={() => setCamera(fit(tree, size, true))} />
    </div>
  </div>;
}

export function Presentation({ tree, title, close }: { tree: Tree; title: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0);
  const index = Math.min(step, tree.items.length - 1);
  const node = tree.items[index].node;
  const previous = () => setStep(Math.max(0, index - 1));
  const next = () => setStep(Math.min(tree.items.length - 1, index + 1));
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="mind-class" aria-label="Modo aula" onClose={close}
    onKeyDown={e => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); previous(); }
      if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
    }}>
    <div className="flex min-h-0 items-center gap-3 px-4 py-3 sm:px-8">
      <span className="badge tone-orange">Modo aula</span><strong className="flex-1 truncate">{title}</strong>
      <Button iconOnly label="Sair do modo aula" onClick={close} icon={<X size={18} />} />
    </div>
    <MapCanvas follow tree={tree} active={node.id} choose={id => setStep(tree.items.findIndex(row => row.node.id === id))} />
    <footer className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
      <div className="max-h-[28dvh] min-w-0 flex-[1_1_420px] overflow-auto [overflow-wrap:anywhere]" aria-live="polite">
        <h2>{node.title}</h2>{node.note && <p className="mt-2 text-base whitespace-pre-wrap text-muted">{node.note}</p>}
      </div>
      <div className="flex items-center gap-4">
        <Button iconOnly label="Tópico anterior" disabled={index === 0} icon={<ArrowLeft size={17} />} onClick={previous} />
        <span>{index + 1} de {tree.items.length}</span>
        <Button variant="primary" iconOnly label="Próximo tópico" disabled={index === tree.items.length - 1} icon={<ArrowRight size={17} />} onClick={next} />
      </div>
    </footer>
  </dialog>;
}
