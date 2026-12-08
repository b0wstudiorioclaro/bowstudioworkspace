import { useCallback, useEffect, useRef, useState } from 'react';
import { friendlyError, supabase } from '@/lib/supabase';
import { useCurrentOrg } from '@/contexts/OrgContext';

interface Options {
  select?: string;
  order?: { column: string; ascending?: boolean };
  /** Filtros extras (além da organização). */
  match?: Record<string, string | number | boolean | null>;
  includeArchived?: boolean;
  realtime?: boolean;
  limit?: number;
  enabled?: boolean;
}

/** Lista e CRUD de uma tabela, sempre dentro da organização ativa. O RLS do banco garante o isolamento. */
export function useRecords<T extends { id: string }>(table: string, options: Options = {}) {
  const { orgId } = useCurrentOrg();
  const { select = '*', order = { column: 'created_at', ascending: false }, match, includeArchived = false, realtime = false, limit = 1000, enabled = true } = options;
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState('');
  const key = JSON.stringify(match || {});
  const version = useRef(0);

  const reload = useCallback(async () => {
    if (!enabled) { setLoading(false); return; }
    const ticket = ++version.current;
    setLoading(current => current || rows.length === 0);
    let query = supabase.from(table).select(select).eq('organization_id', orgId).order(order.column, { ascending: order.ascending ?? false }).limit(limit);
    for (const [column, value] of Object.entries(JSON.parse(key) as Record<string, unknown>)) query = value === null ? query.is(column, null) : query.eq(column, value as string);
    if (!includeArchived && ['clients', 'projects', 'tasks', 'leads', 'campaigns', 'team_members'].includes(table)) query = query.is('archived_at', null);
    const { data, error: failure } = await query;
    if (ticket !== version.current) return;
    setError(failure ? friendlyError(failure) : '');
    if (!failure) setRows((data as unknown as T[]) || []);
    setLoading(false);
    // rows.length só decide o skeleton da primeira carga.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, select, orgId, order.column, order.ascending, key, includeArchived, limit, enabled]);

  useEffect(() => { void reload(); }, [reload]);

  useEffect(() => {
    if (!realtime || !enabled) return;
    const channel = supabase.channel(`${table}:${orgId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table, filter: `organization_id=eq.${orgId}` }, () => { void reload(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [realtime, enabled, table, orgId, reload]);

  const insert = async (values: Partial<T>) => {
    const { data, error: failure } = await supabase.from(table).insert({ ...values, organization_id: orgId }).select(select).single();
    if (failure) throw new Error(friendlyError(failure));
    await reload();
    return data as unknown as T;
  };
  const update = async (id: string, values: Partial<T>) => {
    const previous = rows;
    setRows(current => current.map(row => row.id === id ? { ...row, ...values } : row));
    const { error: failure } = await supabase.from(table).update(values as never).eq('id', id).eq('organization_id', orgId);
    if (failure) { setRows(previous); throw new Error(friendlyError(failure)); }
    void reload();
  };
  const remove = async (id: string) => {
    const { error: failure } = await supabase.from(table).delete().eq('id', id).eq('organization_id', orgId);
    if (failure) throw new Error(friendlyError(failure));
    setRows(current => current.filter(row => row.id !== id));
  };
  return { rows, loading, error, reload, insert, update, remove, orgId };
}
