import { useMemo, useState, type ReactNode } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useRecords } from '@/hooks/useRecords';
import { useToast } from '@/contexts/ToastContext';
import { useConfirm } from '@/components/ui/Confirm';
import { Button } from '@/components/ui/Button';
import { DataTable, emptyRows, type Column } from '@/components/ui/DataTable';
import { ErrorBanner } from '@/components/ui/Feedback';
import { PageHeader, Panel } from '@/components/ui/Layout';
import { RecordForm, type FieldSpec } from '@/components/RecordForm';

export interface ResourceConfig<T> {
  table: string;
  title: string;
  description?: string;
  entity: string;
  fields: FieldSpec[];
  columns: Array<Column<T>>;
  searchText: (row: T) => string;
  label: (row: T) => string;
  select?: string;
  order?: { column: string; ascending?: boolean };
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  deleteImpact?: string;
  /** Ajusta os valores antes de gravar (ex.: listas, campos derivados). */
  prepare?: (values: Record<string, unknown>) => Record<string, unknown> | Promise<Record<string, unknown>>;
  toolbar?: ReactNode;
  empty?: string;
  /** Divide a lista em quadros (ex.: clientes ativos e encerrados). Sem grupos, um quadro só. */
  groups?: Array<{ key: string; title: string; filter: (row: T) => boolean; empty: string }>;
  /** Ações extras de cada linha, antes de editar e excluir (ex.: WhatsApp). */
  rowActions?: (row: T) => ReactNode;
}

/** Lista, busca, criação, edição e exclusão com confirmação para uma tabela. */
export function ResourcePage<T extends { id: string }>({ config }: { config: ResourceConfig<T> }) {
  const { rows, loading, error, reload, insert, update, remove } = useRecords<T>(config.table, { select: config.select, order: config.order });
  const notify = useToast();
  const confirm = useConfirm();
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<T | null | undefined>(undefined);
  const filtered = useMemo(() => {
    const text = query.trim().toLowerCase();
    return text ? rows.filter(row => config.searchText(row).toLowerCase().includes(text)) : rows;
  }, [rows, query, config]);

  const destroy = async (row: T) => {
    if (!await confirm({ title: `Excluir ${config.entity}?`, message: `“${config.label(row)}” será excluído. ${config.deleteImpact || ''}`.trim() })) return;
    try {
      await remove(row.id);
      const snapshot = Object.fromEntries(Object.entries(row).filter(([, value]) => typeof value !== 'object' || value === null || Array.isArray(value)));
      notify(`${config.label(row)} excluído`, { undo: async () => { try { await insert(snapshot as Partial<T>); notify('Exclusão desfeita'); } catch (failure) { notify((failure as Error).message, { error: true }); } } });
    } catch (failure) { notify((failure as Error).message, { error: true }); }
  };

  const columns: Array<Column<T>> = [...config.columns, ...(config.canEdit || config.canDelete || config.rowActions ? [{
    key: 'actions', label: 'Ações', className: 'w-px text-right',
    render: (row: T) => (
      <div className="flex justify-end gap-1">
        {config.rowActions?.(row)}
        {config.canEdit && <Button variant="ghost" iconOnly label={`Editar ${config.label(row)}`} icon={<Pencil size={16} />} onClick={() => setEditing(row)} />}
        {config.canDelete && <Button variant="ghost" iconOnly label={`Excluir ${config.label(row)}`} icon={<Trash2 size={16} />} onClick={() => destroy(row)} />}
      </div>
    )
  }] : [])];

  const search = (className: string) => (
    <label className={`relative block ${className}`}>
      <span className="sr-only">Buscar {config.entity}</span>
      <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-[var(--muted)]" aria-hidden />
      <input className="control pl-9" placeholder="Buscar" value={query} onChange={event => setQuery(event.target.value)} />
    </label>
  );

  return (
    <>
      <PageHeader title={config.title} description={config.description}
        actions={<>{config.toolbar}{config.canCreate && <Button variant="primary" icon={<Plus size={17} />} onClick={() => setEditing(null)}>Novo {config.entity}</Button>}</>} />
      {error && <div className="mb-4"><ErrorBanner message={error} onRetry={reload} /></div>}
      {config.groups ? (
        <div className="grid gap-4">
          {search('max-w-sm')}
          {config.groups.map(group => {
            const items = filtered.filter(group.filter);
            return (
              <Panel key={group.key} title={group.title} actions={!loading && <span className="text-[13px] text-[var(--muted)] tabular-nums">{items.length} {items.length === 1 ? config.entity : `${config.entity}s`}</span>}>
                <DataTable rows={items} columns={columns} loading={loading} caption={group.title}
                  empty={emptyRows(query ? 'Nada encontrado' : group.empty, query ? 'Ajuste a busca.' : undefined)} />
              </Panel>
            );
          })}
        </div>
      ) : (
        <Panel>
          {search('mb-4 max-w-sm')}
          <DataTable rows={filtered} columns={columns} loading={loading} caption={config.title}
            empty={emptyRows(query ? 'Nada encontrado' : config.empty || `Nenhum ${config.entity} cadastrado`, query ? 'Ajuste a busca.' : undefined,
              !query && config.canCreate ? <Button variant="primary" icon={<Plus size={17} />} onClick={() => setEditing(null)}>Cadastrar {config.entity}</Button> : undefined)} />
        </Panel>
      )}
      {editing !== undefined && (
        <RecordForm key={editing?.id || 'new'} open title={editing ? `Editar ${config.entity}` : `Novo ${config.entity}`} fields={config.fields} initial={editing as Record<string, unknown> | null}
          onClose={() => setEditing(undefined)}
          onSubmit={async values => {
            const prepared = config.prepare ? await config.prepare(values) : values;
            if (editing) await update(editing.id, prepared as Partial<T>); else await insert(prepared as Partial<T>);
            notify(editing ? 'Alterações salvas' : `${config.entity[0].toUpperCase()}${config.entity.slice(1)} cadastrado`);
          }} />
      )}
    </>
  );
}
