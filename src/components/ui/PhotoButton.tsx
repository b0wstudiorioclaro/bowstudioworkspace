import { Upload } from 'lucide-react';
import { useAvatarUpload } from '@/hooks/useAvatarUpload';
import { cn } from '@/utils/format';

/** Botão "Trocar foto" da própria pessoa. O input fica oculto e o foco aparece no botão. */
export function PhotoButton({ onDone, compact = false, className }: { onDone?: () => void; compact?: boolean; className?: string }) {
  const { upload, uploading } = useAvatarUpload(onDone);
  const label = uploading ? 'Enviando…' : 'Trocar foto';
  return (
    <label className={cn('btn cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--accent)]', compact && 'btn-ghost', className)} title={compact ? 'Trocar minha foto' : undefined} aria-busy={uploading || undefined}>
      <Upload size={15} aria-hidden />{compact ? <span className="max-sm:sr-only">{label}</span> : label}
      <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={uploading} onChange={upload} aria-label="Trocar minha foto" />
    </label>
  );
}
