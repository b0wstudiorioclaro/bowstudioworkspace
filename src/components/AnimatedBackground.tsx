import { useEffect, useRef } from 'react';
import { useTheme } from '@/contexts/ThemeContext';

/** Fundo animado da marca (WebGL). Com movimento reduzido ou sem WebGL, fica o gradiente estático. */
export function AnimatedBackground() {
  const ref = useRef<HTMLDivElement>(null);
  const { resolved } = useTheme();
  useEffect(() => {
    const surface = ref.current;
    if (!surface || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const controller = new AbortController();
    import('@/lib/grainient.js').then(({ mountGrainient }) => { if (!controller.signal.aborted) mountGrainient(surface, controller.signal); }).catch(() => undefined);
    return () => controller.abort();
  }, []);
  return <div ref={ref} className="grainient" data-theme={resolved} aria-hidden />;
}
