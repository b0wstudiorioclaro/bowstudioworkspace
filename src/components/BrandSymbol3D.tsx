import { useEffect, useRef, useState } from 'react';
import fallback from '@/assets/login-symbol.png';
import { cn } from '@/utils/format';

/** Símbolo 3D do hero do site (three.js, carregado sob demanda). Sem WebGL, mostra a imagem estática do mesmo ângulo. */
export function BrandSymbol3D({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const host = ref.current;
    // No celular o símbolo fica oculto: não baixa o three.js.
    if (!host || !window.matchMedia('(min-width: 1024px)').matches) return;
    const controller = new AbortController();
    import('@/lib/brand-symbol-scene')
      .then(({ mountBrandSymbol }) => { if (!controller.signal.aborted) mountBrandSymbol(host, controller.signal); })
      .catch(() => setFailed(true));
    return () => controller.abort();
  }, []);
  return (
    <div ref={ref} aria-hidden className={cn('overflow-hidden', className ?? 'relative')}>
      {failed && <img src={fallback} alt="" width={704} height={704} className="absolute inset-0 m-auto h-[min(80%,560px)] w-auto object-contain" />}
    </div>
  );
}
