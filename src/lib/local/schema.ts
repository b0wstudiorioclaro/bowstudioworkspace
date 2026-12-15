// Esquema SQLite do modo local: espelha as tabelas do Supabase (supabase/migrations).
// Listas e objetos ficam em JSON; booleanos em 0/1; datas em texto ISO.

const NOW = "(strftime('%Y-%m-%dT%H:%M:%fZ','now'))";
const base = `id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE, created_at TEXT NOT NULL DEFAULT ${NOW}, updated_at TEXT NOT NULL DEFAULT ${NOW}`;

export const SCHEMA_VERSION = 4;

export const DDL = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, username TEXT UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL, salt TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT ${NOW});
CREATE TABLE IF NOT EXISTS organizations (id TEXT PRIMARY KEY, name TEXT NOT NULL, slug TEXT, logo_url TEXT, settings TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL DEFAULT ${NOW}, updated_at TEXT NOT NULL DEFAULT ${NOW});
CREATE TABLE IF NOT EXISTS profiles (id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, full_name TEXT NOT NULL DEFAULT '', avatar_url TEXT, created_at TEXT NOT NULL DEFAULT ${NOW}, updated_at TEXT NOT NULL DEFAULT ${NOW});
CREATE TABLE IF NOT EXISTS team_members (${base}, user_id TEXT REFERENCES users(id) ON DELETE SET NULL, name TEXT NOT NULL, role_title TEXT, skills TEXT, photo_url TEXT, legacy_id TEXT, archived_at TEXT, UNIQUE (organization_id, legacy_id));
CREATE TABLE IF NOT EXISTS clients (${base}, name TEXT NOT NULL, company TEXT, email TEXT, phone TEXT, status TEXT NOT NULL DEFAULT 'ativo', category TEXT NOT NULL DEFAULT 'servico', services TEXT NOT NULL DEFAULT '[]', start_date TEXT, logo_url TEXT, notes TEXT, owner_ids TEXT NOT NULL DEFAULT '[]', legacy_id TEXT, archived_at TEXT, UNIQUE (organization_id, legacy_id));
CREATE TABLE IF NOT EXISTS client_contracts (client_id TEXT PRIMARY KEY REFERENCES clients(id) ON DELETE CASCADE, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE, contract_value REAL, payment_method TEXT, tax_id TEXT, contact_name TEXT, contract_file_path TEXT, contract_url TEXT, contract_status TEXT NOT NULL DEFAULT 'pendente', signed_at TEXT, expires_at TEXT, updated_at TEXT NOT NULL DEFAULT ${NOW});
CREATE TABLE IF NOT EXISTS client_files (${base}, client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'link', url TEXT, file_path TEXT, mime_type TEXT, size_bytes INTEGER, notes TEXT, created_by TEXT);
CREATE TABLE IF NOT EXISTS organization_members (id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE, role TEXT NOT NULL DEFAULT 'collaborator', status TEXT NOT NULL DEFAULT 'active', can_view_finance INTEGER NOT NULL DEFAULT 0, client_id TEXT REFERENCES clients(id) ON DELETE SET NULL, access TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL DEFAULT ${NOW}, UNIQUE (organization_id, user_id));
CREATE TABLE IF NOT EXISTS invitations (id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE, email TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'collaborator', client_id TEXT REFERENCES clients(id) ON DELETE CASCADE, can_view_finance INTEGER NOT NULL DEFAULT 0, access TEXT NOT NULL DEFAULT '{}', token TEXT NOT NULL UNIQUE, invited_by TEXT, expires_at TEXT NOT NULL, accepted_at TEXT, created_at TEXT NOT NULL DEFAULT ${NOW});
CREATE TABLE IF NOT EXISTS projects (${base}, client_id TEXT REFERENCES clients(id) ON DELETE SET NULL, name TEXT NOT NULL, project_url TEXT, photo_url TEXT, description TEXT, category TEXT, status TEXT NOT NULL DEFAULT 'pendente', priority TEXT NOT NULL DEFAULT 'normal', start_date TEXT, deadline TEXT, owner_ids TEXT NOT NULL DEFAULT '[]', briefing_id TEXT, legacy_id TEXT, archived_at TEXT, UNIQUE (organization_id, legacy_id));
CREATE TABLE IF NOT EXISTS project_deliverables (id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, title TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pendente', due_date TEXT, position INTEGER NOT NULL DEFAULT 0, legacy_id TEXT, created_at TEXT NOT NULL DEFAULT ${NOW}, UNIQUE (organization_id, legacy_id));
CREATE TABLE IF NOT EXISTS briefings (${base}, client_id TEXT REFERENCES clients(id) ON DELETE SET NULL, project_id TEXT REFERENCES projects(id) ON DELETE SET NULL, client_name TEXT NOT NULL, title TEXT NOT NULL, types TEXT NOT NULL, token TEXT NOT NULL UNIQUE, message TEXT, expires_at TEXT, sent_at TEXT NOT NULL DEFAULT ${NOW}, responded_at TEXT, reviewed_at TEXT, closed_at TEXT, created_by TEXT);
CREATE TABLE IF NOT EXISTS briefing_responses (id TEXT PRIMARY KEY, briefing_id TEXT NOT NULL UNIQUE REFERENCES briefings(id) ON DELETE CASCADE, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE, answers TEXT NOT NULL, respondent_name TEXT, respondent_email TEXT, submitted_at TEXT NOT NULL DEFAULT ${NOW});
CREATE TABLE IF NOT EXISTS tasks (${base}, client_id TEXT REFERENCES clients(id) ON DELETE SET NULL, project_id TEXT REFERENCES projects(id) ON DELETE SET NULL, deliverable_id TEXT REFERENCES project_deliverables(id) ON DELETE SET NULL, briefing_id TEXT REFERENCES briefings(id) ON DELETE SET NULL, assigned_to TEXT REFERENCES team_members(id) ON DELETE SET NULL, title TEXT NOT NULL, description TEXT, category TEXT, status TEXT NOT NULL DEFAULT 'pendente', priority TEXT NOT NULL DEFAULT 'normal', deadline TEXT, deadline_time TEXT, checklist TEXT NOT NULL DEFAULT '[]', editorial TEXT, reference_url TEXT, completed_at TEXT, legacy_id TEXT, archived_at TEXT, created_by TEXT, UNIQUE (organization_id, legacy_id));
CREATE INDEX IF NOT EXISTS tasks_deadline ON tasks (organization_id, deadline);
CREATE TABLE IF NOT EXISTS task_comments (id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE, task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE, user_id TEXT, body TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT ${NOW});
CREATE TABLE IF NOT EXISTS events (${base}, client_id TEXT REFERENCES clients(id) ON DELETE SET NULL, title TEXT NOT NULL, event_date TEXT NOT NULL, event_time TEXT, notes TEXT, legacy_id TEXT, UNIQUE (organization_id, legacy_id));
CREATE TABLE IF NOT EXISTS leads (${base}, company TEXT NOT NULL, contact TEXT, service TEXT, stage TEXT NOT NULL DEFAULT 'novo', value REAL, owner_id TEXT REFERENCES team_members(id) ON DELETE SET NULL, next_contact TEXT, next_time TEXT, notes TEXT, client_id TEXT REFERENCES clients(id) ON DELETE SET NULL, legacy_id TEXT, archived_at TEXT, UNIQUE (organization_id, legacy_id));
CREATE TABLE IF NOT EXISTS campaigns (${base}, client_id TEXT REFERENCES clients(id) ON DELETE SET NULL, name TEXT NOT NULL, platform TEXT, status TEXT NOT NULL DEFAULT 'ativa', start_date TEXT, end_date TEXT, impressions INTEGER, clicks INTEGER, leads INTEGER, conversions INTEGER, legacy_id TEXT, archived_at TEXT, UNIQUE (organization_id, legacy_id));
CREATE TABLE IF NOT EXISTS campaign_costs (campaign_id TEXT PRIMARY KEY REFERENCES campaigns(id) ON DELETE CASCADE, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE, budget REAL, investment REAL, updated_at TEXT NOT NULL DEFAULT ${NOW});
CREATE TABLE IF NOT EXISTS landing_pages (${base}, client_id TEXT REFERENCES clients(id) ON DELETE SET NULL, project_id TEXT REFERENCES projects(id) ON DELETE SET NULL, name TEXT NOT NULL, url TEXT, status TEXT NOT NULL DEFAULT 'pendente', published_at TEXT, notes TEXT);
CREATE TABLE IF NOT EXISTS approvals (${base}, client_id TEXT REFERENCES clients(id) ON DELETE CASCADE, project_id TEXT REFERENCES projects(id) ON DELETE CASCADE, task_id TEXT REFERENCES tasks(id) ON DELETE CASCADE, title TEXT NOT NULL, description TEXT, file_path TEXT, link_url TEXT, status TEXT NOT NULL DEFAULT 'pending', requested_by TEXT, decided_by TEXT, decided_at TEXT, decision_comment TEXT);
CREATE TABLE IF NOT EXISTS transactions (${base}, client_id TEXT REFERENCES clients(id) ON DELETE SET NULL, project_id TEXT REFERENCES projects(id) ON DELETE SET NULL, partner_id TEXT REFERENCES team_members(id) ON DELETE SET NULL, description TEXT NOT NULL, type TEXT NOT NULL, amount REAL NOT NULL CHECK (amount >= 0), category TEXT, status TEXT NOT NULL DEFAULT 'pending', due_date TEXT, payment_date TEXT, method TEXT, invoice_ref TEXT, legacy_source TEXT, legacy_id TEXT, UNIQUE (organization_id, legacy_source, legacy_id));
CREATE TABLE IF NOT EXISTS finance_settings (organization_id TEXT PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE, pix_key TEXT, receiver_name TEXT, invoice_notes TEXT, updated_at TEXT NOT NULL DEFAULT ${NOW});
CREATE TABLE IF NOT EXISTS notifications (id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE, user_id TEXT NOT NULL, title TEXT NOT NULL, message TEXT, link TEXT, is_read INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT ${NOW});
CREATE TABLE IF NOT EXISTS audit_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, organization_id TEXT NOT NULL, user_id TEXT, action TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id TEXT, summary TEXT, created_at TEXT NOT NULL DEFAULT ${NOW});
CREATE TABLE IF NOT EXISTS files (path TEXT PRIMARY KEY, bucket TEXT NOT NULL, data_url TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT ${NOW});
`;

/** Colunas novas em bancos locais antigos (versão do esquema em que entraram). Aplicadas na abertura do banco. */
export const ADDED_COLUMNS: Array<[table: string, column: string, definition: string]> = [
  ['projects', 'project_url', 'TEXT'],
  ['projects', 'photo_url', 'TEXT'],
  ['organization_members', 'access', "TEXT NOT NULL DEFAULT '{}'"],
  ['invitations', 'access', "TEXT NOT NULL DEFAULT '{}'"],
  ['client_contracts', 'contract_status', "TEXT NOT NULL DEFAULT 'pendente'"],
  ['client_contracts', 'signed_at', 'TEXT'],
  ['client_contracts', 'expires_at', 'TEXT']
];

/** Colunas guardadas como JSON e booleanos, por tabela. */
export const JSON_COLUMNS: Record<string, string[]> = {
  organizations: ['settings'], clients: ['services', 'owner_ids'], projects: ['owner_ids'], tasks: ['checklist', 'editorial'],
  briefings: ['types'], briefing_responses: ['answers'],
  organization_members: ['access'], invitations: ['access']
};
export const BOOL_COLUMNS: Record<string, string[]> = { organization_members: ['can_view_finance'], invitations: ['can_view_finance'], notifications: ['is_read'] };
/** Chave primária das tabelas que não usam "id". */
export const PRIMARY_KEY: Record<string, string> = { client_contracts: 'client_id', campaign_costs: 'campaign_id', finance_settings: 'organization_id' };
/** Tabelas com registro de auditoria (como os gatilhos do Supabase). */
export const AUDITED = ['clients', 'client_files', 'projects', 'tasks', 'transactions', 'leads', 'briefings', 'approvals', 'organization_members', 'invitations', 'campaigns', 'landing_pages', 'events'];
/** Embeds usados nas consultas (alias:tabela(colunas)) e a coluna que liga cada um. */
export const EMBED_KEYS: Record<string, string> = { organizations: 'organization_id', profiles: 'user_id' };
