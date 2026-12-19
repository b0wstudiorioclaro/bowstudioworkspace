import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { friendlyError, supabase } from '@/lib/supabase';
import { useCurrentOrg } from '@/contexts/OrgContext';

interface Options {
  select?: string;
  order?: { column: string; ascending?: boolean };
  /** Filtros extras (além da organização). */
  match?: Record<string, string | number | boolean | null>;
  includeArchived?: boolean;
  /** Mantido por compatibilidade: toda lista já acompanha as mudanças da tabela. */
  realtime?: boolean;
  limit?: number;
  enabled?: boolean;
}

// Barramento de mudanças: quando uma tela grava, todas as listas abertas da mesma tabela recarregam
// em segundo plano, sem esqueleto e sem precisar de F5.
const bus = new EventTarget();
export const emitChange = (table: string) => bus.dispatchEvent(new CustomEvent('change', { detail: table }));

// Um canal do realtime por tabela e organização, compartilhado por todas as listas (mudanças de outras pessoas).
const channels = new Map<string, { count: number; channel: RealtimeChannel }>();
function watchTable(table: string, orgId: string) {
  const key = `${table}:${orgId}`;
  const current = channels.get(key);
  if (current) current.count++;
  else {
    const channel = supabase.channel(`live:${key}`)
      .on('postgres_changes', { event: '*', schema: 'public', table, filter: `organization_id=eq.${orgId}` }, () => emitChange(table))
      .subscribe();
    channels.set(key, { count: 1, channel });
  }
  return () => {
    const entry = channels.get(key);
    if (!entry) return;
    if (--entry.count <= 0) { channels.delete(key); void supabase.removeChannel(entry.channel); }
  };
}

/** Chama `callback` quando a tabela muda (nesta tela, em outra aba ou por outra pessoa). Para consultas próprias. */
export function useTableChanges(table: string, callback: () => void, enabled = true) {
  const { orgId } = useCurrentOrg();
  const latest = useRef(callback);
  useEffect(() => { latest.current = callback; }, [callback]);
  useEffect(() => {
    if (!enabled) return;
    const listener = (event: Event) => { if ((event as CustomEvent<string>).detail === table) latest.current(); };
    bus.addEventListener('change', listener);
    const stop = watchTable(table, orgId);
    return () => { bus.removeEventListener('change', listener); stop(); };
  }, [table, orgId, enabled]);
}

const ARCHIVABLE =['clients', 'projects', 'tasks', 'leads', 'campaigns', 'team_members'];

/** Lista e CRUD de uma tabela, sempre dentro da organização ativa. O RLS do banco garante o isolamento. */
export function useRecords<T extends { id: string }>(table: string, options: Options = {}) {
  const { orgId } = useCurrentOrg();
  const { select = '*', order = { column: 'created_at', ascending: false }, match, includeArchived = false, limit = 1000, enabled = true } = options;
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState('');
  const key = JSON.stringify(match || {});
  const version = useRef(0);
  // O esqueleto aparece só na primeira carga; depois a lista atualiza no lugar.
  const loaded = useRef(false);
  const latest = useRef<T[]>(rows);
  useEffect(() => { latest.current = rows; }, [rows]);

  const reload = useCallback(async () => {
    if (!enabled) { setLoading(false); return; }
    const ticket = ++version.current;
    if (!loaded.current) setLoading(true);
    let query = supabase.from(table).select(select).eq('organization_id', orgId).order(order.column, { ascending: order.ascending ?? false }).limit(limit);
    for (const [column, value] of Object.entries(JSON.parse(key) as Record<string, unknown>)) query = value === null ? query.is(column, null) : query.eq(column, value as string);
    if (!includeArchived && ARCHIVABLE.includes(table)) query = query.is('archived_at', null);
    const { data, error: failure } = await query;
    if (ticket !== version.current) return;
    setError(failure ? friendlyError(failure) : '');
    if (!failure) { setRows((data as unknown as T[]) || []); loaded.current = true; }
    setLoading(false);
  }, [table, select, orgId, order.column, order.ascending, key, includeArchived, limit, enabled]);

  useEffect(() => { void reload(); }, [reload]);

  // Mudanças da mesma tabela feitas em outra tela, aba ou por outra pessoa.
  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const listener = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== table) return;
      clearTimeout(timer);
      timer = setTimeout(() => { void reload(); }, 60);
    };
    bus.addEventListener('change', listener);
    const stop = watchTable(table, orgId);
    // Voltar para a aba traz o que mudou enquanto ela estava em segundo plano.
    const visible = () => { if (document.visibilityState === 'visible') void reload(); };
    document.addEventListener('visibilitychange', visible);
    return () => { clearTimeout(timer); bus.removeEventListener('change', listener); document.removeEventListener('visibilitychange', visible); stop(); };
  }, [enabled, table, orgId, reload]);

  const insert = async (values: Partial<T>) => {
    const { data, error: failure } = await supabase.from(table).insert({ ...values, organization_id: orgId }).select(select).single();
    if (failure) throw new Error(friendlyError(failure));
    const row = data as unknown as T;
    if (row?.id) setRows(current => current.some(item => item.id === row.id) ? current : [...current, row]);
    emitChange(table);
    return row;
  };
  const update = async (id: string, values: Partial<T>, expectedAt?: string) => {
    const previous = latest.current.find(row => row.id === id);
    setRows(current => current.map(row => row.id === id ? { ...row, ...values } : row));
    const request = supabase.from(table).update(values as never).eq('id', id).eq('organization_id', orgId);
    const result = expectedAt ? await request.eq('updated_at', expectedAt).select('id,updated_at').maybeSingle() : await request;
    const failure = result.error || (expectedAt && !result.data ? new Error('O registro mudou. Confira a versão atual antes de salvar.') : null);
    if (failure) {
      // Reverte só o registro alterado, sem desfazer outras mudanças que chegaram nesse meio-tempo.
      if (previous) setRows(current => current.map(row => row.id === id ? previous : row));
      if (expectedAt) void reload();
      throw new Error(friendlyError(failure));
    }
    if (expectedAt && result.data) {
      const updated = result.data as { updated_at: string };
      setRows(current => current.map(row => row.id === id ? { ...row, updated_at: updated.updated_at } : row));
    }
    emitChange(table);
  };
  const remove = async (id: string) => {
    const { error: failure } = await supabase.from(table).delete().eq('id', id).eq('organization_id', orgId);
    if (failure) throw new Error(friendlyError(failure));
    setRows(current => current.filter(row => row.id !== id));
    emitChange(table);
  };
  return { rows, loading, error, reload, insert, update, remove, orgId };
}
