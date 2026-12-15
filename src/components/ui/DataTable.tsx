import { useMemo, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { EmptyState, Skeleton } from '@/components/ui/Feedback';

export interface Column<T> { key: string; label: string; render: (row: T) => ReactNode; className?: string }

/** Tabela acessível com paginação; vira cartões no celular. */
export function DataTable<T extends { id: string }>({ rows, columns, loading, empty, caption, pageSize = 20, footer }: {
  rows: T[]; columns: Array<Column<T>>; loading?: boolean; empty: ReactNode; caption: string; pageSize?: number; footer?: ReactNode;
}) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, pages - 1);
  const visible = useMemo(() => rows.slice(current * pageSize, current * pageSize + pageSize), [rows, current, pageSize]);
  if (loading) return <Skeleton rows={5} />;
  if (!rows.length) return <>{empty}</>;
  return (
    <div className="grid gap-3">
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={caption}>
        <table className="data-table">
          <caption className="sr-only">{caption}</caption>
          <thead><tr>{columns.map(column => <th key={column.key} scope="col" className={column.className}>{column.label}</th>)}</tr></thead>
          {/* No celular a 1ª coluna (identificação) e as ações ocupam a linha toda, sem rótulo. */}
          <tbody>{visible.map(row => <tr key={row.id}>{columns.map((column, index) => <td key={column.key} data-label={index === 0 || column.key === 'actions' ? undefined : column.label} data-actions={column.key === 'actions' || undefined} className={column.className}>{column.render(row)}</td>)}</tr>)}</tbody>
          {footer && <tfoot>{footer}</tfoot>}
        </table>
      </div>
      {pages > 1 && (
        <nav aria-label="Paginação" className="flex items-center justify-end gap-2 text-[13px] text-[var(--muted)]">
          <span>Página {current + 1} de {pages} · {rows.length} registros</span>
          <Button iconOnly label="Página anterior" icon={<ChevronLeft size={16} />} disabled={current === 0} onClick={() => setPage(current - 1)} />
          <Button iconOnly label="Próxima página" icon={<ChevronRight size={16} />} disabled={current >= pages - 1} onClick={() => setPage(current + 1)} />
        </nav>
      )}
    </div>
  );
}

export const emptyRows = (title: string, text?: string, action?: ReactNode) => <EmptyState title={title} text={text} action={action} />;
