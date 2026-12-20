// Cliente local: SQLite (sql.js) no navegador com a mesma interface do cliente Supabase usada pelas telas.
// O arquivo do banco fica salvo no IndexedDB deste navegador.
import initSqlJs, { type Database, type SqlValue } from 'sql.js';
import { signatureDeadline, validSigner } from '@/utils/domain';
import { permissionsFor } from '@/utils/permissions';
import { PROJECT_STAGES } from '@/features/projects/defaults';
import { SERVICE_OF_CATEGORY } from '@/features/projects/categories';
import type { Client, ClientContract, Contract, Membership } from '@/types';
import { ADDED_COLUMNS, AUDITED, BOOL_COLUMNS, DDL, EMBED_KEYS, JSON_COLUMNS, PRIMARY_KEY, SCHEMA_VERSION } from '@/lib/local/schema';

type Row = Record<string, unknown>;
interface Result<T = unknown> { data: T | null; error: LocalError | null; count?: number | null }
class LocalError extends Error { constructor(message: string, public code = '') { super(message); } }

const now = () => new Date().toISOString();
const uuid = () => crypto.randomUUID();
const token = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const SESSION_KEY = 'bow-local-session';
const DB_NAME = 'bow-sqlite', STORE = 'files', FILE = 'bow.sqlite';

// Persistência do arquivo SQLite no IndexedDB ------------------------------------------
function idb<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest): Promise<T | undefined> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(undefined);
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const request = action(open.result.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => { resolve(request.result as T); open.result.close(); };
      request.onerror = () => { reject(request.error); open.result.close(); };
    };
  });
}

// Senhas: PBKDF2-SHA256 com sal aleatório (Web Crypto nativo).
async function hashPassword(password: string, salt: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 210000 }, key, 256);
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}

export function createLocalClient(options: { wasmUrl?: string; initial?: Uint8Array } = {}) {
  let db: Database;
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Map<string, Set<() => void>>();
  const authListeners = new Set<(event: string, session: unknown) => void>();
  const files = new Map<string, string>();
  const broadcast = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('bow-local-db') : null;

  const sqlConfig = () => (options.wasmUrl ? { locateFile: () => options.wasmUrl! } : undefined) as Parameters<typeof initSqlJs>[0];

  const engine = initSqlJs(sqlConfig());
  async function reloadSaved() {
    const SQL = await engine;
    const bytes = await idb<Uint8Array>('readonly', store => store.get(FILE));
    if (!bytes || pendingTables.size) return;
    const next = new SQL.Database(bytes);
    if (!next.exec("SELECT 1 FROM meta WHERE key='schema' AND value='" + SCHEMA_VERSION + "'").length) { next.close(); return; }
    db.close(); db = next;
    db.exec('PRAGMA foreign_keys = ON');
  }

  async function boot() {
    const SQL = await engine;
    const saved = options.initial || await idb<Uint8Array>('readonly', store => store.get(FILE)).catch(() => undefined);
    db = saved ? new SQL.Database(saved) : new SQL.Database();
    db.exec(DDL); upgradeSchema();
    if (!one('SELECT value FROM meta WHERE key = ?', ['seeded'])) await seed();
    db.run('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', ['schema', String(SCHEMA_VERSION)]);
    for (const row of all('SELECT path, data_url FROM files')) files.set(String(row.path), String(row.data_url));
    broadcast?.addEventListener('message', async event => {
      // Outra aba gravou: recarrega o arquivo e avisa as telas.
      await reloadSaved();
      for (const table of (event.data?.tables as string[]) || []) listeners.get(table)?.forEach(fn => fn());
    });
  }

  const all = (sql: string, params: SqlValue[] = []): Row[] => {
    const statement = db.prepare(sql);
    statement.bind(params);
    const rows: Row[] = [];
    while (statement.step()) rows.push(statement.getAsObject());
    statement.free();
    return rows;
  };
  const one = (sql: string, params: SqlValue[] = []) => all(sql, params)[0];
  let pendingTables = new Set<string>();
  // Grava o arquivo no IndexedDB e avisa as outras abas.
  const flush = async () => {
    clearTimeout(saveTimer);
    const tables = [...pendingTables];
    pendingTables = new Set();
    await idb('readwrite', store => store.put(exportBytes(), FILE));
    broadcast?.postMessage({ tables });
  };
  // sql.js reabre o arquivo ao exportar e perde os PRAGMAs da conexão.
  function exportBytes() {
    const bytes = db.export();
    db.exec('PRAGMA foreign_keys = ON');
    return bytes;
  }
  const changed = (tables: string[]) => {
    tables.forEach(table => pendingTables.add(table));
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { void flush(); }, 250);
    for (const table of tables) listeners.get(table)?.forEach(fn => queueMicrotask(fn));
  };
  // Grava antes de fechar a aba para não perder a última alteração.
  if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { if (pendingTables.size) void flush(); });

  // Conversão de valores entre o app e o SQLite.
  const columnsOf = (table: string) => all(`PRAGMA table_info(${table})`).map(row => String(row.name));
  const toSql = (table: string, column: string, value: unknown): SqlValue => {
    if (value === undefined || value === null) return null;
    if (JSON_COLUMNS[table]?.includes(column)) return JSON.stringify(value);
    if (typeof value === 'boolean') return value ? 1 : 0;
    if (typeof value === 'object') return JSON.stringify(value);
    return value as SqlValue;
  };
  const fromSql = (table: string, row: Row) => {
    for (const column of JSON_COLUMNS[table] || []) if (typeof row[column] === 'string') { try { row[column] = JSON.parse(row[column] as string); } catch { /* texto inválido fica como está */ } }
    for (const column of BOOL_COLUMNS[table] || []) if (column in row) row[column] = Boolean(row[column]);
    return row;
  };
  const sqlError = (error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('UNIQUE')) return new LocalError('Já existe um registro com estes dados.', '23505');
    if (message.includes('FOREIGN KEY')) return new LocalError('Este registro está vinculado a outro e não pode ser alterado assim.', '23503');
    if (message.includes('NOT NULL') || message.includes('CHECK')) return new LocalError('Preencha os campos obrigatórios com valores válidos.', '23514');
    return new LocalError(message);
  };

  const session = () => { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null') as { user: { id: string; email: string } } | null; } catch { return null; } };
  const currentUser = () => session()?.user.id || null;
  const access = (orgId: string) => {
    const member = one("SELECT role, access FROM organization_members WHERE user_id = ? AND organization_id = ? AND status = 'active'", [currentUser(), orgId]);
    return permissionsFor(member ? fromSql('organization_members', member) as unknown as Membership : null);
  };
  const audit = (table: string, action: string, row: Row) => {
    if (!AUDITED.includes(table) || !row.organization_id) return;
    db.run('INSERT INTO audit_logs (organization_id, user_id, action, entity_type, entity_id, summary) VALUES (?, ?, ?, ?, ?, ?)',
      [String(row.organization_id), currentUser(), action, table, String(row.id ?? ''), String(row.title ?? row.name ?? row.description ?? row.company ?? row.email ?? '').slice(0, 200)]);
  };
  const notifyRoles = (org: string, roles: string[], title: string, message: string, link: string) => {
    for (const member of all(`SELECT user_id FROM organization_members WHERE organization_id = ? AND status = 'active' AND role IN (${roles.map(() => '?').join(',')})`, [org, ...roles])) {
      if (member.user_id === currentUser()) continue;
      db.run('INSERT INTO notifications (id, organization_id, user_id, title, message, link) VALUES (?, ?, ?, ?, ?, ?)', [uuid(), org, String(member.user_id), title, message, link]);
    }
  };

  // Bancos criados por versões anteriores ganham as colunas novas sem perder dados.
  function upgradeSchema() {
    for (const [table, column, definition] of ADDED_COLUMNS) {
      if (!all(`PRAGMA table_info(${table})`).some(row => row.name === column)) db.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
    db.run('CREATE UNIQUE INDEX IF NOT EXISTS one_task_per_node ON tasks(mind_node_id) WHERE mind_node_id IS NOT NULL');
  }

  async function seed() {
    // Primeiro acesso: usuário admin (senha admin) como owner da organização BØW Studio.
    const userId = uuid(), orgId = uuid(), salt = token();
    db.run('INSERT INTO users (id, email, username, password_hash, salt) VALUES (?, ?, ?, ?, ?)', [userId, 'admin@local', 'admin', await hashPassword('admin', salt), salt]);
    db.run('INSERT INTO profiles (id, full_name) VALUES (?, ?)', [userId, 'Admin']);
    db.run('INSERT INTO organizations (id, name) VALUES (?, ?)', [orgId, 'BØW Studio']);
    db.run('INSERT INTO organization_members (id, organization_id, user_id, role, can_view_finance) VALUES (?, ?, ?, ?, 1)', [uuid(), orgId, userId, 'owner']);
    db.run('INSERT INTO team_members (id, organization_id, user_id, name, role_title) VALUES (?, ?, ?, ?, ?)', [uuid(), orgId, userId, 'Admin', 'Owner']);
    db.run('INSERT INTO finance_settings (organization_id) VALUES (?)', [orgId]);
    db.run("INSERT INTO meta (key, value) VALUES ('seeded', ?)", [now()]);
    changed([]);
  }

  const ready = boot();

  // Construtor de consultas no formato do supabase-js ------------------------------------------
  class Query<T = Row[]> implements PromiseLike<Result<T>> {
    private filters: Array<[string, SqlValue | undefined, string]> = [];
    private sort: Array<[string, boolean]> = [];
    private max?: number;
    private columns = '*';
    private mode: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select';
    private payload: Row[] = [];
    private conflict = '';
    private returning = false;
    private shape: 'many' | 'single' | 'maybe' = 'many';
    private countOnly = false;
    constructor(private table: string) {}

    select(columns = '*', opts: { count?: string; head?: boolean } = {}) { this.columns = columns; if (this.mode !== 'select') this.returning = true; if (opts.head) this.countOnly = true; return this; }
    insert(values: Row | Row[]) { this.mode = 'insert'; this.payload = Array.isArray(values) ? values : [values]; return this; }
    upsert(values: Row | Row[], opts: { onConflict?: string } = {}) { this.mode = 'upsert'; this.payload = Array.isArray(values) ? values : [values]; this.conflict = opts.onConflict || PRIMARY_KEY[this.table] || 'id'; return this; }
    update(values: Row) { this.mode = 'update'; this.payload = [values]; return this; }
    delete() { this.mode = 'delete'; return this; }
    eq(column: string, value: unknown) { this.filters.push([column, toSql(this.table, column, value), '=']); return this; }
    is(column: string, _value: null) { this.filters.push([column, undefined, 'IS NULL']); return this; }
    not(column: string, _op: string, _value: null) { this.filters.push([column, undefined, 'IS NOT NULL']); return this; }
    order(column: string, opts: { ascending?: boolean } = {}) { this.sort.push([column, opts.ascending ?? true]); return this; }
    limit(count: number) { this.max = count; return this; }
    single() { this.shape = 'single'; return this as unknown as Query<Row>; }
    maybeSingle() { this.shape = 'maybe'; return this as unknown as Query<Row | null>; }

    private where() {
      const valid = new Set(columnsOf(this.table));
      const parts = this.filters.filter(([column]) => valid.has(column)).map(([column, , op]) => op === '=' ? `"${column}" = ?` : `"${column}" ${op}`);
      return { sql: parts.length ? ` WHERE ${parts.join(' AND ')}` : '', params: this.filters.filter(([column, , op]) => valid.has(column) && op === '=').map(([, value]) => value as SqlValue) };
    }
    private project(rows: Row[]) {
      const parts = this.columns.split(/,(?![^(]*\))/).map(part => part.trim()).filter(Boolean);
      return rows.map(raw => {
        const row = fromSql(this.table, { ...raw });
        if (parts.includes('*') && parts.length === 1) return row;
        const out: Row = parts.includes('*') ? { ...row } : {};
        for (const part of parts) {
          const embed = /^(\w+):(\w+)\(([^)]*)\)$/.exec(part);
          if (embed) {
            const [, alias, target, cols] = embed;
            const key = EMBED_KEYS[target];
            const found = key && row[key] ? one(`SELECT * FROM ${target} WHERE id = ?`, [row[key] as SqlValue]) : undefined;
            out[alias] = found ? Object.fromEntries(Object.entries(fromSql(target, found)).filter(([name]) => cols.split(',').map(item => item.trim()).includes(name) || cols.trim() === '*')) : null;
            continue;
          }
          const alias = /^(\w+):(\w+)$/.exec(part);
          if (alias) { out[alias[1]] = row[alias[2]]; continue; }
          if (part !== '*') out[part] = row[part];
        }
        return out;
      });
    }
    private finish(rows: Row[]): Result<T> {
      if (this.shape === 'single') return rows.length === 1 ? { data: rows[0] as T, error: null } : { data: null, error: new LocalError(rows.length ? 'Mais de um registro encontrado.' : 'Registro não encontrado.', 'PGRST116') };
      if (this.shape === 'maybe') return { data: (rows[0] ?? null) as T, error: null };
      return { data: rows as T, error: null, count: rows.length };
    }

    async run(): Promise<Result<T>> {
      await ready;
      try {
        const table = this.table;
        if (table === 'contract_links') throw new LocalError('Acesso restrito.');
        const area = ['contracts', 'partner_signatures'].includes(table) ? 'financeiro' : ['mind_maps', 'mind_nodes'].includes(table) ? 'demandas' : null;
        const valid = new Set(columnsOf(table));
        if (!valid.size) return { data: null, error: new LocalError(`Tabela ${table} não existe.`) };
        const key = PRIMARY_KEY[table] || 'id';
        if (this.mode === 'select') {
          const { sql, params } = this.where();
          if (area) {
            const org = this.filters.find(([column]) => column === 'organization_id')?.[1];
            if (!org || !access(String(org)).view(area)) throw new LocalError('Acesso restrito.');
          }
          if (this.countOnly) return { data: null, error: null, count: Number(one(`SELECT COUNT(*) AS n FROM ${table}${sql}`, params)?.n || 0) };
          const order = this.sort.filter(([column]) => valid.has(column)).map(([column, asc]) => `"${column}" IS NULL, "${column}" ${asc ? 'ASC' : 'DESC'}`).join(', ');
          return this.finish(this.project(all(`SELECT * FROM ${table}${sql}${order ? ` ORDER BY ${order}` : ''}${this.max ? ` LIMIT ${Math.floor(this.max)}` : ''}`, params)));
        }
        if (table === 'partner_signatures') throw new LocalError('Salve a assinatura pelo seu perfil.');
        const written: Row[] = [];
        db.exec('BEGIN');
        try {
          if (this.mode === 'insert' || this.mode === 'upsert') {
            for (const input of this.payload) {
              const row: Row = { ...input };
              if (area && (this.mode === 'upsert' || !access(String(row.organization_id)).edit(area))) throw new LocalError('Acesso restrito.');
              if (table === 'mind_nodes' && !row.parent_id) throw new LocalError('Informe o tópico pai.');
              if (table === 'contracts' && ['contract_status','history','link_until','signature','signer_name','signer_email','signed_at','partners'].some(key => key in row)) throw new LocalError('Crie um rascunho.');
              if (valid.has('id') && !row.id && key === 'id') row.id = uuid();
              if (table === 'briefings' && !row.token) row.token = token();
              if (table === 'invitations') { row.token ||= uuid(); row.expires_at ||= new Date(Date.now() + 14 * 864e5).toISOString(); }
              const cols = Object.keys(row).filter(column => valid.has(column) && row[column] !== undefined);
              const values = cols.map(column => toSql(table, column, row[column]));
              let sql = `INSERT INTO ${table} (${cols.map(column => `"${column}"`).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`;
              if (this.mode === 'upsert') {
                const conflictCols = this.conflict.split(',').map(item => item.trim());
                const updates = cols.filter(column => !conflictCols.includes(column) && column !== 'id').map(column => `"${column}" = excluded."${column}"`);
                if (valid.has('updated_at')) updates.push(`updated_at = '${now()}'`);
                sql += ` ON CONFLICT (${conflictCols.map(column => `"${column}"`).join(', ')}) DO ${updates.length ? `UPDATE SET ${updates.join(', ')}` : 'NOTHING'}`;
              }
              db.run(sql, values);
              const conflictCols = (this.mode === 'upsert' ? this.conflict : key).split(',').map(item => item.trim());
              const saved = one(`SELECT * FROM ${table} WHERE ${conflictCols.map(column => `"${column}" IS ?`).join(' AND ')}`, conflictCols.map(column => toSql(table, column, row[column])));
              if (saved) { written.push(saved); audit(table, this.mode === 'insert' ? 'insert' : 'update', saved); }
            }
          } else {
            const { sql, params } = this.where();
            if (!sql) throw new LocalError('Operação sem filtro bloqueada.');
            const targets = all(`SELECT * FROM ${table}${sql}`, params);
            if (area && targets.some(row => !access(String(row.organization_id)).edit(area))) throw new LocalError('Acesso restrito.');
            if (table === 'mind_nodes' && this.mode === 'delete' && targets.some(row => !row.parent_id)) throw new LocalError('Exclua o mapa para remover a raiz.');
            if (this.mode === 'update') {
              const values = { ...this.payload[0] };
              if (table === 'contracts' && (targets.some(row => row.contract_status !== 'pendente') ||
                Object.keys(values).some(key => !['title','company_name','client_id','client_name','contract_value','payment_method','body','expires_at','attachment_name','attachment_data','service','kind','project_id','details'].includes(key)))) {
                throw new LocalError('Só é possível editar rascunhos.');
              }
              if (area && ['organization_id','map_id','parent_id'].some(key => key in values)) throw new LocalError('Vínculo inválido.');
              if (valid.has('updated_at')) values.updated_at = now();
              const cols = Object.keys(values).filter(column => valid.has(column) && column !== key);
              if (cols.length) db.run(`UPDATE ${table} SET ${cols.map(column => `"${column}" = ?`).join(', ')}${sql}`, [...cols.map(column => toSql(table, column, values[column])), ...params]);
              for (const target of targets) { const saved = one(`SELECT * FROM ${table} WHERE "${key}" = ?`, [target[key] as SqlValue]); if (saved) { written.push(saved); audit(table, 'update', saved); } }
            } else {
              db.run(`DELETE FROM ${table}${sql}`, params);
              for (const target of targets) audit(table, 'delete', target);
              written.push(...targets);
            }
          }
          db.exec('COMMIT');
        } catch (error) { db.exec('ROLLBACK'); throw error; }
        const related = table === 'mind_maps' ? ['mind_nodes', 'tasks'] : table === 'mind_nodes' ? ['mind_maps', 'tasks'] : [];
        changed([table, ...related, 'audit_logs', 'notifications']);
        return this.returning || this.shape !== 'many' ? this.finish(this.project(written)) : { data: null, error: null };
      } catch (error) { return { data: null, error: error instanceof LocalError ? error : sqlError(error) }; }
    }
    then<A = Result<T>, B = never>(resolve?: ((value: Result<T>) => A | PromiseLike<A>) | null, reject?: ((reason: unknown) => B | PromiseLike<B>) | null) { return this.run().then(resolve, reject); }
  }

  // Funções do banco (equivalentes às RPCs do Supabase) -------------------------------------------
  const linkedContract = (key: unknown) => {
    const row = one(`SELECT c.* FROM contracts c JOIN contract_links l ON c.id = l.contract_id
      WHERE l.token = ? AND c.contract_status = 'enviado' AND c.link_until > ?`, [String(key), now()]);
    return row ? fromSql('contracts', row) as unknown as Contract : null;
  };
  const recordEvent = (item: Contract, kind: Contract['history'][number]['kind']) => {
    const at = now();
    db.run('UPDATE contracts SET history = ?, updated_at = ? WHERE id = ?', [JSON.stringify([...item.history, { kind, at }]), at, item.id]);
  };
  const contractRow = (id: string) => fromSql('contracts', one('SELECT * FROM contracts WHERE id = ?', [id])) as unknown as Contract;
  // Espelho de app.onboard_contract: cliente, cobrança e, se for projeto, projeto com as etapas padrão.
  const onboard = (id: string) => {
    const item = contractRow(id);
    const org = item.organization_id, same = (value: unknown) => String(value ?? '').trim().toLocaleLowerCase('pt-BR');
    const digits = (value: unknown) => String(value ?? '').replace(/\D/g, '');
    const tax = item.details.tax_id?.trim() || null, name = item.client_name.trim().slice(0, 160);
    const label = item.service ? SERVICE_OF_CATEGORY[item.service] || item.service : null;
    const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date(item.signed_at || Date.now()));
    const accounts = all('SELECT * FROM clients WHERE organization_id = ?', [org]).map(row => fromSql('clients', row) as unknown as Client);
    const bills = all('SELECT * FROM client_contracts WHERE organization_id = ?', [org]) as unknown as ClientContract[];
    const open = accounts.filter(row => !row.archived_at);
    const account = accounts.find(row => row.id === item.client_id)
      ?? (digits(tax).length >= 11 ? open.find(row => bills.some(bill => bill.client_id === row.id && digits(bill.tax_id) === digits(tax))) : undefined)
      ?? open.find(row => same(row.name) === same(name)) ?? open.find(row => row.company && same(row.company) === same(name));
    const client = account?.id ?? uuid();
    const bill = bills.find(row => row.client_id === client);
    if (!account) db.run('INSERT INTO clients (id, organization_id, name, email, category, services, start_date) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [client, org, name, item.signer_email, item.kind ?? 'projeto', JSON.stringify(label ? [label] : []), day]);
    else db.run('UPDATE clients SET email = ?, status = ?, category = ?, services = ?, updated_at = ? WHERE id = ?', [account.email || item.signer_email,
      account.status === 'encerrado' ? 'ativo' : account.status, item.kind === 'servico' && bill?.contract_value == null ? 'servico' : account.category,
      JSON.stringify(!label || account.services.some(service => same(service) === same(label)) ? account.services : [...account.services, label]), now(), client]);
    const fresh = bill?.contract_value == null || Number(bill.contract_value) === Number(item.contract_value);
    db.run(`INSERT OR REPLACE INTO client_contracts (client_id, organization_id, contract_value, payment_method, tax_id, contact_name, contract_file_path, contract_url, contract_status, signed_at, expires_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [client, org, bill?.contract_value ?? item.contract_value, bill?.payment_method || item.payment_method || null, bill?.tax_id || tax,
      bill?.contact_name || item.signer_name, bill?.contract_file_path ?? null, bill?.contract_url ?? null, fresh ? 'assinado' : bill?.contract_status ?? 'pendente',
      fresh ? day : bill?.signed_at ?? null, fresh ? item.expires_at : bill?.expires_at ?? null, now()]);
    let project = item.project_id;
    if (item.kind === 'projeto' && !project) {
      project = uuid();
      const title = item.details.project_name?.trim() || (account?.name ?? name) + (label ? ' · ' + label : '');
      db.run('INSERT INTO projects (id, organization_id, client_id, name, category, start_date) VALUES (?, ?, ?, ?, ?, ?)', [project, org, client, title.slice(0, 160), item.service, day]);
      for (const [position, stage] of PROJECT_STAGES.entries()) db.run('INSERT INTO project_deliverables (id, organization_id, project_id, title, position) VALUES (?, ?, ?, ?, ?)', [uuid(), org, project, stage, position]);
    }
    db.run('UPDATE contracts SET client_id = ?, project_id = ? WHERE id = ?', [client, project, id]);
    recordEvent(item, 'onboard');
  };
  /** A assinatura vale mesmo que o cadastro automático falhe. */
  const afterSignature = (id: string) => {
    let note = 'Contrato assinado';
    db.exec('SAVEPOINT onboarding');
    try { onboard(id); db.exec('RELEASE onboarding'); }
    catch { db.exec('ROLLBACK TO onboarding; RELEASE onboarding'); note = 'Contrato assinado: conclua o cadastro do cliente'; }
    const item = contractRow(id);
    notifyRoles(item.organization_id, ['owner'], note, item.client_name + ' · ' + item.title, '/contratos/' + id);
  };
  const rpcs: Record<string, (args: Row) => unknown> = {
    save_partner_signature: ({ org, legal_name, tax_id, drawing, authorized }) => {
      const user = currentUser(), name = String(legal_name ?? '').trim();
      if (!user || access(String(org)).role !== 'owner') throw new LocalError('Somente os sócios têm assinatura no contrato.');
      if (name.length < 3 || name.length > 160) throw new LocalError('Informe seu nome completo.');
      if (drawing != null && (String(drawing).length > 180000 || !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(String(drawing)))) throw new LocalError('Desenhe a assinatura novamente.');
      if (drawing != null && authorized !== true) throw new LocalError('Autorize o uso da assinatura nos contratos.');
      const old = one('SELECT * FROM partner_signatures WHERE organization_id = ? AND user_id = ?', [String(org), user]);
      const at = drawing == null ? null : old?.signature === drawing ? String(old.authorized_at) : now();
      db.run(`INSERT INTO partner_signatures (id, organization_id, user_id, legal_name, tax_id, signature, authorized_at) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (organization_id, user_id) DO UPDATE SET legal_name = excluded.legal_name, tax_id = excluded.tax_id, signature = excluded.signature, authorized_at = excluded.authorized_at, updated_at = ?`,
        [uuid(), String(org), user, name, String(tax_id ?? '').trim(), drawing == null ? null : String(drawing), at, now()]);
      return null;
    },
    manage_contract: ({ contract_id, command, expected_at, signed_on }) => {
      const row = one('SELECT * FROM contracts WHERE id = ?', [String(contract_id)]);
      if (!row || !access(String(row.organization_id)).editFinance) throw new LocalError('Contrato indisponível.');
      const item = fromSql('contracts', row) as unknown as Contract;
      if (item.updated_at !== expected_at) throw new LocalError('O contrato mudou. Atualize a página e confira a versão.');
      const { id, contract_status: status } = item;
      if (command === 'onboard') {
        if (!['assinado', 'encerrado'].includes(status)) throw new LocalError('O contrato ainda não foi assinado.');
        onboard(id);
        return null;
      }
      let link = null;
      if (command === 'send' && (status === 'pendente' || status === 'enviado')) {
        if (!item.body.trim() && !item.attachment_name) throw new LocalError('Inclua o texto ou o arquivo do contrato.');
        const until = signatureDeadline(item.expires_at, new Date());
        if (until <= now()) throw new LocalError('A vigência já terminou.');
        if (item.link_until && item.link_until > now()) return one('SELECT token FROM contract_links WHERE contract_id = ?', [id]).token;
        link = uuid();
        db.run('INSERT OR REPLACE INTO contract_links(contract_id, token) VALUES (?, ?)', [id, link]);
        // Cópia das assinaturas autorizadas: trocar a assinatura no perfil depois não altera este documento.
        const partners = all(`SELECT p.* FROM partner_signatures p JOIN organization_members m ON m.organization_id = p.organization_id AND m.user_id = p.user_id
          WHERE p.organization_id = ? AND m.role = 'owner' AND m.status = 'active' AND p.signature IS NOT NULL ORDER BY m.created_at, p.legal_name`, [item.organization_id])
          .map(row => ({ name: row.legal_name, tax_id: row.tax_id, signature: row.signature, at: now() }));
        db.run("UPDATE contracts SET contract_status = 'enviado', link_until = ?, partners = ? WHERE id = ?", [until, JSON.stringify(partners), id]);
      } else if (command === 'revoke' && status === 'enviado') {
        db.run('DELETE FROM contract_links WHERE contract_id = ?', [id]);
        db.run("UPDATE contracts SET contract_status = 'pendente', link_until = NULL, partners = '[]' WHERE id = ?", [id]);
      } else if (command === 'register' && status === 'pendente') {
        const day = String(signed_on);
        const todaySP = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
        if (!item.attachment_name || !/^\d{4}-\d\d-\d\d$/.test(day) || day > todaySP || (item.expires_at && day > item.expires_at)) {
          throw new LocalError('Anexe o original assinado e informe uma data válida.');
        }
        db.run("UPDATE contracts SET contract_status = 'assinado', signed_at = ? WHERE id = ?", [day + 'T15:00:00Z', id]);
      } else if (command === 'close' && status === 'assinado') {
        db.run("UPDATE contracts SET contract_status = 'encerrado' WHERE id = ?", [id]);
      } else throw new LocalError('Ação indisponível para esta versão do contrato.');
      recordEvent(item, command);
      if (command === 'register') afterSignature(id);
      return link;
    },
    get_public_contract: ({ share_token }) => {
      const item = linkedContract(share_token);
      if (!item) return null;
      if (item.history.at(-1)?.kind === 'send') recordEvent(item, 'view');
      const { id, title, company_name, client_name, contract_value, payment_method, body, expires_at, attachment_name, attachment_data, kind, service, partners } = item;
      const { entry, days, months } = item.details;
      return { id, title, company_name, client_name, contract_value, payment_method, body, expires_at, attachment_name, attachment_data, kind, service, partners, details: { entry, days, months } };
    },
    sign_contract: ({ share_token, full_name, email, accepted, drawing }) => {
      if (!validSigner(String(full_name ?? ''), String(email ?? ''), accepted === true) ||
        (drawing != null && (String(drawing).length > 180000 || !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(String(drawing))))) {
        throw new LocalError('Confira o nome, o e-mail e o aceite.');
      }
      const item = linkedContract(share_token);
      if (!item) throw new LocalError('Link indisponível ou já utilizado.');
      const at = now();
      db.run('DELETE FROM contract_links WHERE contract_id = ?', [item.id]);
      db.run(`UPDATE contracts SET contract_status = 'assinado', link_until = NULL, signed_at = ?, signer_name = ?, signer_email = ?, signature = ? WHERE id = ?`,
        [at, String(full_name).trim(), String(email).trim(), drawing ? String(drawing) : null, item.id]);
      recordEvent(item, 'sign');
      afterSignature(item.id);
      return at;
    },
    create_organization: ({ org_name }) => {
      const user = currentUser(); if (!user) throw new LocalError('Entre para criar a organização.');
      const id = uuid(); const person = one('SELECT full_name FROM profiles WHERE id = ?', [user])?.full_name || 'Owner';
      db.run('INSERT INTO organizations (id, name) VALUES (?, ?)', [id, String(org_name).trim()]);
      db.run("INSERT INTO organization_members (id, organization_id, user_id, role, can_view_finance) VALUES (?, ?, ?, 'owner', 1)", [uuid(), id, user]);
      db.run("INSERT INTO team_members (id, organization_id, user_id, name, role_title) VALUES (?, ?, ?, ?, 'Owner')", [uuid(), id, user, String(person)]);
      db.run('INSERT INTO finance_settings (organization_id) VALUES (?)', [id]);
      return id;
    },
    get_invitation: ({ invite_token }) => {
      const row = one('SELECT i.email, i.role, i.expires_at, i.accepted_at, o.name AS organization FROM invitations i JOIN organizations o ON o.id = i.organization_id WHERE i.token = ?', [String(invite_token)]);
      return row ? { email: row.email, role: row.role, organization: row.organization, expired: String(row.expires_at) <= now(), accepted: Boolean(row.accepted_at) } : null;
    },
    accept_invitation: ({ invite_token }) => {
      const user = currentUser(); const invite = one('SELECT * FROM invitations WHERE token = ? AND accepted_at IS NULL', [String(invite_token)]);
      if (!user || !invite) throw new LocalError('Convite inválido ou expirado.');
      db.run('INSERT OR IGNORE INTO organization_members (id, organization_id, user_id, role, client_id, can_view_finance, access) VALUES (?, ?, ?, ?, ?, ?, ?)', [uuid(), String(invite.organization_id), user, String(invite.role), invite.client_id as SqlValue, Number(invite.can_view_finance), String(invite.access ?? '{}')]);
      db.run('UPDATE invitations SET accepted_at = ? WHERE id = ?', [now(), String(invite.id)]);
      return invite.organization_id;
    },
    get_public_briefing: ({ briefing_token }) => {
      const row = one('SELECT b.*, o.name AS organization, (SELECT COUNT(*) FROM briefing_responses r WHERE r.briefing_id = b.id) AS answered FROM briefings b JOIN organizations o ON o.id = b.organization_id WHERE b.token = ?', [String(briefing_token)]);
      if (!row) return null;
      const today = new Date().toISOString().slice(0, 10);
      return { title: row.title, client_name: row.client_name, types: JSON.parse(String(row.types)), message: row.message, expires_at: row.expires_at, organization: row.organization,
        state: row.closed_at ? 'closed' : Number(row.answered) ? 'answered' : row.expires_at && String(row.expires_at) < today ? 'expired' : 'open' };
    },
    submit_briefing_response: ({ briefing_token, response_answers, name, email }) => {
      const briefing = one('SELECT * FROM briefings WHERE token = ?', [String(briefing_token)]);
      if (!briefing) throw new LocalError('Briefing não encontrado.');
      if (briefing.closed_at || (briefing.expires_at && String(briefing.expires_at) < new Date().toISOString().slice(0, 10))) throw new LocalError('Este briefing não aceita mais respostas.', '42501');
      if (one('SELECT id FROM briefing_responses WHERE briefing_id = ?', [String(briefing.id)])) throw new LocalError('Este briefing já foi respondido.', '23505');
      db.run('INSERT INTO briefing_responses (id, briefing_id, organization_id, answers, respondent_name, respondent_email) VALUES (?, ?, ?, ?, ?, ?)', [uuid(), String(briefing.id), String(briefing.organization_id), JSON.stringify(response_answers), (name as string) || null, (email as string) || null]);
      db.run('UPDATE briefings SET responded_at = ? WHERE id = ?', [now(), String(briefing.id)]);
      notifyRoles(String(briefing.organization_id), ['owner', 'admin', 'manager'], 'Briefing respondido', String(briefing.title), `/briefings/${briefing.id}`);
      return null;
    },
    local_create_user: async ({ organization_id, email, full_name, password, role, client_id, can_view_finance, access }) => {
      if (!currentUser() || one("SELECT role FROM organization_members WHERE organization_id = ? AND user_id = ? AND role = 'owner'", [String(organization_id), currentUser()]) === undefined) throw new LocalError('Somente os sócios criam acessos.', '42501');
      const id = uuid(), salt = token(), login = String(email).trim().toLowerCase();
      db.run('INSERT INTO users (id, email, username, password_hash, salt) VALUES (?, ?, ?, ?, ?)', [id, login.includes('@') ? login : `${login}@local`, login.includes('@') ? null : login, await hashPassword(String(password), salt), salt]);
      db.run('INSERT INTO profiles (id, full_name) VALUES (?, ?)', [id, String(full_name)]);
      db.run('INSERT INTO organization_members (id, organization_id, user_id, role, client_id, can_view_finance, access) VALUES (?, ?, ?, ?, ?, ?, ?)', [uuid(), String(organization_id), id, String(role), (client_id as string) || null, can_view_finance ? 1 : 0, JSON.stringify(access && typeof access === 'object' ? access : {})]);
      if (role !== 'client') db.run('INSERT INTO team_members (id, organization_id, user_id, name) VALUES (?, ?, ?, ?)', [uuid(), String(organization_id), id, String(full_name)]);
      return id;
    },
    local_reset_password: async ({ organization_id, user_id, password }) => {
      if (one("SELECT role FROM organization_members WHERE organization_id = ? AND user_id = ? AND role = 'owner'", [String(organization_id), currentUser()]) === undefined) throw new LocalError('Somente os sócios redefinem senhas.', '42501');
      const salt = token();
      db.run('UPDATE users SET password_hash = ?, salt = ? WHERE id = ?', [await hashPassword(String(password), salt), salt, String(user_id)]);
      return null;
    }
  };

  const setSession = (user: { id: string; email: string } | null, event: string) => {
    const value = user ? { user, access_token: 'local', expires_at: Math.floor(Date.now() / 1000) + 86400 * 30 } : null;
    try { if (value) localStorage.setItem(SESSION_KEY, JSON.stringify(value)); else localStorage.removeItem(SESSION_KEY); } catch { /* navegação privada */ }
    authListeners.forEach(fn => fn(event, value));
    return value;
  };

  const runRpc = async (name: string, args: Row): Promise<Result> => {
    const contract = name.endsWith('_contract');
    // Só as funções com hash de senha são assíncronas. Não ceda a conexão no meio de uma transação.
    const transactional = !['local_create_user', 'local_reset_password'].includes(name);
    try {
      if (contract && !options.initial) {
        if (pendingTables.size) await flush();
        await reloadSaved();
      }
      const changes = () => one('SELECT total_changes() AS n').n;
      const before = changes();
      if (transactional) db.exec('BEGIN');
      const data = transactional ? rpcs[name](args) : await rpcs[name](args);
      if (transactional) db.exec('COMMIT');
      if (!contract || changes() !== before) {
        changed(contract ? ['contracts', 'clients', 'client_contracts', 'projects', 'project_deliverables', 'notifications'] : name === 'save_partner_signature' ? ['partner_signatures'] : ['organizations', 'organization_members', 'team_members', 'briefings', 'briefing_responses', 'notifications', 'invitations', 'users']);
        await flush();
      }
      return { data: data ?? null, error: null };
    } catch (error) {
      if (transactional) { try { db.exec('ROLLBACK'); } catch { /* já encerrada */ } }
      return { data: null, error: error instanceof LocalError ? error : sqlError(error) };
    }
  };
  const client = {
    local: true as const,
    from: (table: string) => new Query(table),
    rpc: async (name: string, args: Row = {}): Promise<Result> => {
      await ready;
      if (!rpcs[name]) return { data: null, error: new LocalError(`Função ${name} indisponível no modo local.`) };
      // Abertura, revogação e assinatura em abas diferentes precisam comparar a última versão persistida.
      if (name.endsWith('_contract') && typeof navigator !== 'undefined' && navigator.locks) {
        return navigator.locks.request('bow-contracts', () => runRpc(name, args));
      }
      return runRpc(name, args);
    },
    channel: (name: string) => {
      const subscriptions: Array<[string, () => void]> = [];
      const channel = {
        name,
        on: (_type: string, filter: { table: string }, callback: () => void) => { subscriptions.push([filter.table, callback]); return channel; },
        subscribe: () => { for (const [table, callback] of subscriptions) { if (!listeners.has(table)) listeners.set(table, new Set()); listeners.get(table)!.add(callback); } return channel; },
        unsubscribe: () => { for (const [table, callback] of subscriptions) listeners.get(table)?.delete(callback); }
      };
      return channel;
    },
    removeChannel: async (channel: { unsubscribe: () => void }) => { channel.unsubscribe(); return 'ok'; },
    auth: {
      getSession: async () => { await ready; const value = session(); const exists = value && one('SELECT id FROM users WHERE id = ?', [value.user.id]); return { data: { session: exists ? value : null }, error: null }; },
      getUser: async () => ({ data: { user: session()?.user ?? null }, error: null }),
      onAuthStateChange: (callback: (event: string, session: unknown) => void) => { authListeners.add(callback); return { data: { subscription: { unsubscribe: () => authListeners.delete(callback) } } }; },
      signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
        await ready;
        const login = email.trim().toLowerCase();
        const user = one('SELECT * FROM users WHERE email = ? OR username = ?', [login, login]);
        if (!user || await hashPassword(password, String(user.salt)) !== user.password_hash) return { data: { session: null, user: null }, error: new LocalError('Invalid login credentials') };
        const value = setSession({ id: String(user.id), email: String(user.email) }, 'SIGNED_IN');
        return { data: { session: value, user: value!.user }, error: null };
      },
      signUp: async ({ email, password, options: opts }: { email: string; password: string; options?: { data?: { full_name?: string } } }) => {
        await ready;
        const login = email.trim().toLowerCase();
        // Modo local: o cadastro é aberto (a conta só existe neste navegador). Convites pendentes ligam a conta à organização;
        // sem convite, a pessoa cria a própria organização na configuração inicial e não vê os dados das outras.
        const invites = all('SELECT * FROM invitations WHERE lower(email) = ? AND accepted_at IS NULL', [login]);
        if (one('SELECT id FROM users WHERE email = ? OR username = ?', [login, login])) return { data: { user: null, session: null }, error: new LocalError('User already registered') };
        const id = uuid(), salt = token();
        db.run('INSERT INTO users (id, email, password_hash, salt) VALUES (?, ?, ?, ?)', [id, login, await hashPassword(password, salt), salt]);
        db.run('INSERT INTO profiles (id, full_name) VALUES (?, ?)', [id, opts?.data?.full_name || login.split('@')[0]]);
        for (const invite of invites) {
          db.run('INSERT OR IGNORE INTO organization_members (id, organization_id, user_id, role, client_id, can_view_finance, access) VALUES (?, ?, ?, ?, ?, ?, ?)', [uuid(), String(invite.organization_id), id, String(invite.role), invite.client_id as SqlValue, Number(invite.can_view_finance), String(invite.access ?? '{}')]);
          db.run('UPDATE invitations SET accepted_at = ? WHERE id = ?', [now(), String(invite.id)]);
        }
        changed(['users']);
        const value = setSession({ id, email: login }, 'SIGNED_IN');
        return { data: { user: value!.user, session: value }, error: null };
      },
      signOut: async () => { setSession(null, 'SIGNED_OUT'); return { error: null }; },
      resetPasswordForEmail: async () => ({ data: null, error: new LocalError('No modo local não há envio de e-mail. Peça a um sócio para redefinir sua senha em Configurações → Equipe e acessos.') }),
      updateUser: async ({ password }: { password?: string }) => {
        const user = currentUser();
        if (!user) return { data: { user: null }, error: new LocalError('Entre novamente.') };
        if (password) { const salt = token(); db.run('UPDATE users SET password_hash = ?, salt = ? WHERE id = ?', [await hashPassword(password, salt), salt, user]); changed(['users']); }
        return { data: { user: session()?.user ?? null }, error: null };
      }
    },
    storage: {
      from: (bucket: string) => ({
        upload: async (path: string, file: Blob) => {
          await ready;
          const dataUrl = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsDataURL(file); });
          db.run('INSERT OR REPLACE INTO files (path, bucket, data_url) VALUES (?, ?, ?)', [`${bucket}/${path}`, bucket, dataUrl]);
          files.set(`${bucket}/${path}`, dataUrl);
          changed(['files']);
          return { data: { path }, error: null };
        },
        getPublicUrl: (path: string) => ({ data: { publicUrl: files.get(`${bucket}/${path}`) || '' } }),
        // No modo local o arquivo já está no banco: o "link assinado" é o próprio data URL.
        createSignedUrl: async (path: string) => {
          await ready;
          const url = files.get(`${bucket}/${path}`);
          return url ? { data: { signedUrl: url }, error: null } : { data: null, error: new LocalError('Arquivo não encontrado.') };
        },
        remove: async (paths: string[]) => {
          await ready;
          for (const path of paths) { db.run('DELETE FROM files WHERE path = ?', [`${bucket}/${path}`]); files.delete(`${bucket}/${path}`); }
          changed(['files']);
          return { data: paths.map(name => ({ name })), error: null };
        }
      })
    },
    /** Arquivo .sqlite completo, para backup ou para levar a outro computador. */
    exportDatabase: async () => { await ready; return exportBytes(); },
    importDatabase: async (bytes: Uint8Array) => {
      await ready;
      const SQL = await engine;
      const next = new SQL.Database(bytes);
      if (!next.exec("SELECT name FROM sqlite_master WHERE name = 'organizations'").length) throw new LocalError('Este arquivo não é um banco do BØW Studio.');
      db.close(); db = next; db.exec(DDL); upgradeSchema();
      db.run('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', ['schema', String(SCHEMA_VERSION)]);
      files.clear();
      for (const row of all('SELECT path, data_url FROM files')) files.set(String(row.path), String(row.data_url));
      await idb('readwrite', store => store.put(exportBytes(), FILE));
      broadcast?.postMessage({ tables: [] });
    },
    ready
  };
  return client;
}

export type LocalClient = ReturnType<typeof createLocalClient>;
