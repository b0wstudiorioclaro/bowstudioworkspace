import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { ArrowLeft, ArrowRight, CheckSquare, Maximize, Minus, Plus, StickyNote, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import type { MindNode } from '@/types';
import { cn } from '@/utils/format';
import { nodeColor, type Tree } from './layout';

function Wires({ tree }: { tree: Tree }) {
  return <g fill="none" stroke="var(--line-strong)" strokeWidth={2}>
    {tree.links.map((path, i) => <path key={i} d={path} />)}
  </g>;
}

export function Preview({ tree }: { tree: Tree }) {
  return <svg aria-hidden className="mind-dots h-40 w-full" viewBox={'0 0 ' + tree.width + ' ' + tree.height}>
    <Wires tree={tree} />
    {tree.items.map(({ node, x, y, width, height, depth, lines }) => <g key={node.id}>
      <rect x={x} y={y} width={width} height={height} rx="18" stroke={depth ? nodeColor(node.color) : 'var(--brand)'}
        fill={!depth ? 'var(--brand)' : node.color === 'neutral' ? 'var(--surface-2)' : 'var(--tone-' + node.color + '-bg)'} />
      {lines.map((line, i) => <text key={i} x={x + width / 2} y={y + height / 2 + 5 + (i - (lines.length - 1) / 2) * 20}
        textAnchor="middle" fontWeight="700" fontSize="14" fill={depth ? 'var(--ink)' : 'var(--on-brand)'}>{line}</text>)}
    </g>)}
  </svg>;
}

interface CanvasProps {
  tree: Tree; active: string; choose: (id: string) => void; hidden?: Set<string>; linked?: Set<string>;
  toggle?: (id: string) => void; edit?: (node: MindNode) => void; add?: (node: MindNode) => void;
}

export function MapCanvas({ tree, active, choose, hidden, linked, toggle, edit, add }: CanvasProps) {
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; top: number; left: number } | null>(null);
  const [scale, setZoom] = useState<number | null>(1);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const zoom = scale ?? Math.min(size.width / tree.width, size.height / tree.height, 1);
  const item = tree.items.find(row => row.node.id === active);
  const centerX = item ? item.x + item.width / 2 : 0;
  const centerY = item ? item.y + item.height / 2 : 0;
  useLayoutEffect(() => {
    const box = viewport.current;
    if (!box) return;
    const observer = new ResizeObserver(() => setSize({ width: box.clientWidth, height: box.clientHeight }));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const box = viewport.current;
    if (!box) return;
    box.scrollLeft = centerX * zoom - box.clientWidth / 2;
    box.scrollTop = centerY * zoom - box.clientHeight / 2;
  }, [centerX, centerY, zoom, tree.width, tree.height, size]);
  const begin = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    const box = e.currentTarget;
    drag.current = { x: e.clientX, y: e.clientY, top: box.scrollTop, left: box.scrollLeft };
    box.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const { x, y, top, left } = drag.current;
    e.currentTarget.scrollTo(left + x - e.clientX, top + y - e.clientY);
  };
  const keyboard = (e: KeyboardEvent, node: MindNode, index: number) => {
    if (e.key === 'F2' && edit) { e.preventDefault(); edit(node); return; }
    if ((e.key === 'Insert' || e.key === '+') && add) { e.preventDefault(); add(node); return; }
    if (!toggle || !e.key.startsWith('Arrow')) return;
    const next = e.key === 'ArrowLeft' ? node.parent_id
      : e.key === 'ArrowRight' ? tree.items.find(row => row.node.parent_id === node.id)?.node.id
      : tree.items[index + (e.key === 'ArrowUp' ? -1 : 1)]?.node.id;
    e.preventDefault();
    if (next) {
      choose(next);
      viewport.current?.querySelector<HTMLButtonElement>('[data-topic="' + next + '"]')?.focus({ preventScroll: true });
    }
  };
  return <div className="mind-stage mind-dots">
    <div className="mind-viewport nav-scroll" ref={viewport} role="group" aria-label="Tópicos do mapa"
      onPointerDown={begin} onPointerMove={move} onLostPointerCapture={() => { drag.current = null; }}>
      <div className="mind-plane" style={{ width: Math.ceil(tree.width * zoom), height: Math.ceil(tree.height * zoom) }}>
        <div style={{ transform: 'scale(' + zoom + ')', width: tree.width, height: tree.height, transformOrigin: 'top left', position: 'relative' }}>
          <svg aria-hidden width={tree.width} height={tree.height} className="pointer-events-none absolute inset-0"><Wires tree={tree} /></svg>
          {tree.items.map(({ node, x, y, width, height, depth, lines, children }, index) => {
            const folded = hidden?.has(node.id);
            return <div key={node.id} className={cn('mind-node', !depth && 'is-root', node.id === active && 'is-selected')}
              style={{ left: x, top: y, width, height, '--node-color': nodeColor(node.color) } as CSSProperties}
              data-color={node.color}>
              <button type="button" className="mind-topic" data-topic={node.id} aria-label={node.title} aria-pressed={node.id === active}
                onClick={() => choose(node.id)} onDoubleClick={() => edit?.(node)} onKeyDown={e => keyboard(e, node, index)}>
                {lines.map((line, i) => <span key={i}>{line}</span>)}
              </button>
              {!!children && toggle && <button type="button" className="mind-count" aria-expanded={!folded}
                aria-label={(folded ? 'Expandir ' : 'Recolher ') + node.title} title={folded ? 'Expandir ramo' : 'Recolher ramo'}
                onClick={() => toggle(node.id)}><span>{folded ? '+' + children : children}</span></button>}
              {(node.note || linked?.has(node.id)) && <span className="mind-flags">
                {node.note && <StickyNote aria-label="Com anotação" size={13} />}{linked?.has(node.id) && <CheckSquare aria-label="Com demanda" size={13} />}
              </span>}
            </div>;
          })}
        </div>
      </div>
    </div>
    <div role="group" aria-label="Zoom" className="mind-zoom">
      <Button variant="ghost" iconOnly label="Diminuir zoom" icon={<Minus size={16} />} disabled={zoom <= .15} onClick={() => setZoom(Math.max(.15, zoom - .15))} />
      <button type="button" className="min-h-10 min-w-12 text-xs font-bold" title="Restaurar zoom" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
      <Button variant="ghost" iconOnly label="Aumentar zoom" icon={<Plus size={16} />} onClick={() => setZoom(Math.min(2, zoom + .15))} />
      <Button variant="ghost" iconOnly label="Ajustar à tela" aria-pressed={scale === null} icon={<Maximize size={16} />} onClick={() => setZoom(null)} />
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
    <MapCanvas tree={tree} active={node.id} choose={id => setStep(tree.items.findIndex(row => row.node.id === id))} />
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
