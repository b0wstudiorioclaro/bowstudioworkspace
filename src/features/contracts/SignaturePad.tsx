import { useRef, useState, type PointerEvent } from 'react';
import { Eraser } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';

const WIDTH = 800, HEIGHT = 240;
/** Mesmo limite conferido pelo banco. */
const LIMIT = 180_000;

/** Foto ou print da assinatura: tira o fundo claro, recorta as sobras e encaixa no quadro. */
async function fitImage(file: File, pad: HTMLCanvasElement) {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
  const copy = document.createElement('canvas');
  copy.width = Math.max(1, Math.round(image.width * scale)); copy.height = Math.max(1, Math.round(image.height * scale));
  const ctx = copy.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0, copy.width, copy.height);
  const pixels = ctx.getImageData(0, 0, copy.width, copy.height);
  let left = copy.width, top = copy.height, right = -1, bottom = -1;
  for (let i = 0; i < pixels.data.length; i += 4) {
    const r = pixels.data[i], g = pixels.data[i + 1], b = pixels.data[i + 2], a = pixels.data[i + 3];
    const light = (r * .3 + g * .59 + b * .11) * a / 255 + 255 - a;
    // Níveis fixos de transparência deixam o PNG leve mesmo quando a origem é uma foto.
    const alpha = light > 165 ? 0 : light > 130 ? 128 : 255;
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = 17; pixels.data[i + 3] = alpha;
    if (alpha) {
      const x = i / 4 % copy.width, y = Math.floor(i / 4 / copy.width);
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) throw new Error('Não encontramos o traço da assinatura. Use uma imagem com fundo claro e traço escuro.');
  ctx.putImageData(pixels, 0, 0);
  const w = right - left + 1, h = bottom - top + 1, fit = Math.min((WIDTH - 40) / w, (HEIGHT - 30) / h);
  const target = pad.getContext('2d')!;
  target.clearRect(0, 0, WIDTH, HEIGHT);
  target.drawImage(copy, left, top, w, h, (WIDTH - w * fit) / 2, (HEIGHT - h * fit) / 2, w * fit, h * fit);
}

/** Quadro de assinatura: mouse, dedo ou caneta. Com `upload`, também aceita imagem. */
export function SignaturePad({ legend, change, upload = false }: { legend: string; change: (image: string | null) => void; upload?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawn = useRef(false);
  const [error, setError] = useState('');
  const publish = () => {
    const image = canvas.current!.toDataURL();
    if (image.length > LIMIT) { setError('A assinatura ficou pesada demais. Limpe e faça um traço mais simples.'); change(null); }
    else { setError(''); change(image); }
  };
  const clear = () => { canvas.current?.getContext('2d')?.clearRect(0, 0, WIDTH, HEIGHT); drawn.current = false; setError(''); change(null); };
  const draw = (event: PointerEvent<HTMLCanvasElement>) => {
    const pad = event.currentTarget;
    const ctx = pad.getContext('2d');
    if (!ctx || !event.isPrimary) return;
    const box = pad.getBoundingClientRect();
    const x = (event.clientX - box.left) * pad.width / box.width;
    const y = (event.clientY - box.top) * pad.height / box.height;
    if (event.type === 'pointerdown') {
      pad.setPointerCapture(event.pointerId);
      ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(x, y);
    } else if (pad.hasPointerCapture(event.pointerId)) {
      ctx.lineTo(x, y); ctx.stroke(); drawn.current = true;
    }
  };
  const load = async (file: File) => {
    setError('');
    try { await fitImage(file, canvas.current!); drawn.current = true; publish(); }
    catch (reason) { setError(reason instanceof Error && reason.message.startsWith('Não') ? reason.message : 'Não foi possível abrir a imagem. Use PNG ou JPG.'); }
  };
  return <fieldset className="min-w-0">
    <legend className="mb-2 text-[13px] font-bold text-muted">{legend}</legend>
    <canvas ref={canvas} width={WIDTH} height={HEIGHT} aria-label="Desenhe sua assinatura com o mouse ou o dedo"
      className="block w-full touch-none rounded-2xl bg-white" onPointerDown={draw} onPointerMove={draw}
      onLostPointerCapture={() => { if (drawn.current) publish(); }} />
    <Button variant="ghost" icon={<Eraser size={15} />} onClick={clear}>Limpar desenho</Button>
    {upload && <TextField className="mt-2" label="Ou envie uma imagem da assinatura" type="file" accept="image/png,image/jpeg,image/webp" hint="Foto ou print com fundo claro. O fundo é retirado automaticamente."
      onChange={event => { const file = event.target.files?.[0]; if (file) void load(file); event.target.value = ''; }} />}
    {error && <p role="alert" className="mt-2 text-[13px] font-medium text-[var(--red)]">{error}</p>}
  </fieldset>;
}
