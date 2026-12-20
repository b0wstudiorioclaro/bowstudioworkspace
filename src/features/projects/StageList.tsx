import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { flushSync } from 'react-dom';
import { Check, GripVertical } from 'lucide-react';
import { cn } from '@/utils/format';
import { dropIndex, moveItem, shiftOf, slotTop, type Box } from './stageDrag';

const GAP = 8;
const EASE = 'cubic-bezier(.2, .8, .2, 1)';
const SLIDE = `transform 220ms ${EASE}`;
const HOLD_MS = 220;
const EDGE = 56;

interface Drag { title: string; from: number; to: number; grab: number; y: number; boxes: Box[]; frame: number }

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const center = (element: Element) => { const box = element.getBoundingClientRect(); return box.top + box.height / 2; };

/**
 * Etapas do escopo em caixinhas que podem ser reordenadas. O bloco inteiro é arrastável: no mouse basta puxar;
 * no toque, segurar um instante (assim a rolagem continua livre) ou puxar direto pela alça.
 * Durante o arraste o bloco flutua sobre os outros, que deslizam para abrir a vaga. Setas na alça fazem o mesmo.
 */
export function StageList({ stages, selected, onToggle, onReorder }: {
  stages: string[]; selected: string[]; onToggle: (title: string) => void; onReorder: (next: string[]) => void;
}) {
  const listRef = useRef<HTMLOListElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const [preview, setPreview] = useState<{ title: string; from: number; to: number } | null>(null);
  const [announce, setAnnounce] = useState('');

  const items = () => Array.from(listRef.current?.children ?? []) as HTMLElement[];

  // No toque, o navegador só deixa de rolar a página se o movimento for cancelado aqui.
  useEffect(() => {
    const list = listRef.current;
    const hold = (event: TouchEvent) => { if (drag.current && event.cancelable) event.preventDefault(); };
    list?.addEventListener('touchmove', hold, { passive: false });
    return () => { list?.removeEventListener('touchmove', hold); stop.current?.(); };
  }, []);

  /** Aplica a nova ordem e anima cada bloco de onde ele estava na tela até o lugar definitivo. */
  const commit = (title: string, from: number, to: number) => {
    const elements = items();
    const before = new Map(elements.map(element => [element, center(element)]));
    const moved = elements[from];
    const lifted = moved.style.transform !== '';
    const focused = document.activeElement as HTMLElement | null;
    flushSync(() => {
      setPreview(null);
      if (to !== from) {
        onReorder(moveItem(stages, from, to));
        setAnnounce(`${title} na posição ${to + 1} de ${stages.length}.`);
      }
    });
    for (const element of elements) { element.style.transition = 'none'; element.style.transform = ''; }
    if (focused && moved.contains(focused)) focused.focus({ preventScroll: true });
    if (!reducedMotion()) for (const element of elements) {
      const delta = (before.get(element) ?? 0) - center(element);
      if (Math.abs(delta) < 1 && element !== moved) continue;
      const top = element === moved ? { zIndex: 20 } : {};
      element.animate([
        { transform: `translateY(${delta}px)${element === moved && lifted ? ' scale(1.03)' : ''}`, ...top, ...(element === moved && lifted ? { boxShadow: 'var(--shadow-3)' } : {}) },
        { transform: 'none', ...top }
      ], { duration: 260, easing: EASE });
    }
    for (const element of elements) element.style.transition = '';
  };

  const update = () => {
    const state = drag.current;
    const list = listRef.current;
    if (!state || !list) return;
    const { boxes, from } = state;
    const last = boxes[boxes.length - 1];
    const top = Math.max(-GAP, Math.min(state.y - list.getBoundingClientRect().top - state.grab, last.top + last.height - boxes[from].height + GAP));
    const to = dropIndex(boxes, from, top);
    items().forEach((element, index) => {
      if (index === from) element.style.transform = `translateY(${top - boxes[from].top}px) scale(1.03)`;
      else {
        const shift = shiftOf(index, from, to, boxes[from].height + GAP);
        element.style.transform = shift ? `translateY(${shift}px)` : '';
      }
    });
    if (slotRef.current) slotRef.current.style.transform = `translateY(${slotTop(boxes, from, to)}px)`;
    if (to !== state.to) { state.to = to; setPreview({ title: state.title, from, to }); }
  };

  const begin = (title: string, pointerY: number) => {
    const list = listRef.current;
    const from = stages.indexOf(title);
    if (!list || from < 0) return;
    const elements = items();
    elements.forEach(element => element.getAnimations().forEach(animation => animation.cancel()));
    const boxes = elements.map(element => ({ top: element.offsetTop, height: element.offsetHeight }));
    drag.current = { title, from, to: from, boxes, y: pointerY, grab: pointerY - list.getBoundingClientRect().top - boxes[from].top, frame: 0 };
    elements.forEach((element, index) => { element.style.transition = index === from ? 'none' : SLIDE; });
    if (slotRef.current) slotRef.current.style.height = `${boxes[from].height}px`;
    flushSync(() => setPreview({ title, from, to: from }));
    update();
    // Perto das bordas, o painel rola sozinho.
    const scroller = list.closest<HTMLElement>('.overflow-y-auto');
    const tick = () => {
      const state = drag.current;
      if (!state) return;
      if (scroller) {
        const box = scroller.getBoundingClientRect();
        const speed = state.y < box.top + EDGE ? -(box.top + EDGE - state.y) : Math.max(0, state.y - box.bottom + EDGE);
        const previous = scroller.scrollTop;
        if (speed) scroller.scrollTop += Math.max(-12, Math.min(12, speed / 4));
        if (scroller.scrollTop !== previous) update();
      }
      state.frame = requestAnimationFrame(tick);
    };
    drag.current.frame = requestAnimationFrame(tick);
  };

  const press = (title: string, event: ReactPointerEvent) => {
    if (event.button !== 0 || !event.isPrimary || stop.current) return;
    const { pointerId, clientX, clientY } = event;
    const onHandle = !!(event.target as Element).closest('[data-handle]');
    const needsHold = event.pointerType === 'touch' && !onHandle;
    let y = clientY;
    let timer = 0;

    const finish = (drop: boolean, pressed = false) => {
      stop.current?.();
      const state = drag.current;
      if (!state) return;
      cancelAnimationFrame(state.frame);
      drag.current = null;
      // Soltar o bloco não pode marcar ou desmarcar a etapa.
      const swallow = (click: MouseEvent) => { click.preventDefault(); click.stopPropagation(); };
      window.addEventListener('click', swallow, true);
      const release = () => window.setTimeout(() => window.removeEventListener('click', swallow, true), 60);
      if (pressed) window.addEventListener('pointerup', release, { once: true });
      else release();
      commit(state.title, state.from, drop ? state.to : state.from);
    };
    const move = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      y = next.clientY;
      if (drag.current) { drag.current.y = y; update(); return; }
      const distance = Math.hypot(next.clientX - clientX, y - clientY);
      if (needsHold) { if (distance > 8) stop.current?.(); }
      else if (distance > 4) { begin(title, clientY); if (drag.current) { (drag.current as Drag).y = y; update(); } }
    };
    const up = (next: PointerEvent) => { if (next.pointerId === pointerId) finish(true); };
    const cancel = (next: PointerEvent) => { if (next.pointerId === pointerId) finish(false); };
    const key = (next: KeyboardEvent) => { if (next.key === 'Escape' && drag.current) { next.preventDefault(); next.stopPropagation(); finish(false, true); } };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', key, true);
    if (needsHold) timer = window.setTimeout(() => { begin(title, y); navigator.vibrate?.(12); }, HOLD_MS);
    stop.current = () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', key, true);
      if (drag.current) cancelAnimationFrame(drag.current.frame);
      stop.current = null;
    };
  };

  const step = (title: string, from: number, to: number) => {
    if (drag.current || to < 0 || to >= stages.length) return;
    commit(title, from, to);
  };

  return (
    <div className="relative">
      <div ref={slotRef} aria-hidden className={cn('pointer-events-none absolute inset-x-0 top-0 rounded-xl border border-dashed border-[var(--brand)] bg-[color-mix(in_srgb,var(--brand)_5%,transparent)] transition-transform duration-200', !preview && 'hidden')} />
      <ol ref={listRef} className={cn('relative grid gap-2', preview && 'cursor-grabbing')}>
        {stages.map((title, index) => {
          const on = selected.includes(title);
          const lifted = preview?.title === title;
          const number = !preview ? index : lifted ? preview.to : index + shiftOf(index, preview.from, preview.to, 1);
          return (
            <li key={title} data-lifted={lifted || undefined} onPointerDown={event => press(title, event)}
              onContextMenu={event => { if (drag.current) event.preventDefault(); }}
              className={cn('flex min-h-12 select-none items-center rounded-xl border [-webkit-touch-callout:none]',
                on ? 'border-[var(--brand)] bg-[color-mix(in_srgb,var(--brand)_8%,var(--surface-3))]' : 'border-[var(--line)] bg-[var(--surface-3)] hover:border-[var(--line-strong)]',
                lifted && 'relative z-20 border-[var(--brand)] bg-[color-mix(in_srgb,var(--brand)_20%,var(--surface-3))] shadow-[var(--shadow-3)]')}>
              <button type="button" data-handle aria-label={`Mover ${title}`} aria-describedby="stage-move-hint" title="Arraste para mudar a ordem"
                className={cn('grid size-11 shrink-0 touch-none place-items-center rounded-l-xl text-[var(--muted)] hover:text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-[var(--brand)]', preview ? 'cursor-grabbing' : 'cursor-grab')}
                onKeyDown={event => {
                  if (event.key === 'ArrowUp') { event.preventDefault(); step(title, index, index - 1); }
                  if (event.key === 'ArrowDown') { event.preventDefault(); step(title, index, index + 1); }
                }}>
                <GripVertical size={18} aria-hidden />
              </button>
              <label className={cn('flex min-h-12 flex-1 items-center gap-3 py-2 pr-3', preview ? 'cursor-grabbing' : 'cursor-grab')}>
                <input type="checkbox" className="size-4 shrink-0 cursor-pointer accent-[var(--brand)]" checked={on} onChange={() => onToggle(title)} />
                <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-[var(--surface-2)] text-[12px] font-bold tabular-nums text-[var(--muted)]">{number + 1}</span>
                <span className="font-medium">{title}</span>
                {on && <Check size={15} aria-hidden className="ml-auto shrink-0 text-[var(--accent)]" />}
              </label>
            </li>
          );
        })}
      </ol>
      <p id="stage-move-hint" className="sr-only">Use as setas para cima e para baixo para mudar a posição.</p>
      <p aria-live="polite" className="sr-only">{announce}</p>
    </div>
  );
}
