-- BØW Studio Gestão: estrutura multi-tenant.
-- Toda tabela de negócio tem organization_id; o isolamento é feito por RLS (próxima migração).

create schema if not exists app;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- Tipos ---------------------------------------------------------------------
create type public.org_role as enum ('owner', 'admin', 'manager', 'collaborator', 'client');
create type public.member_status as enum ('active', 'invited', 'disabled');
create type public.work_status as enum ('pendente', 'em_andamento', 'concluido', 'pausado', 'esperando_material', 'esperando_retorno', 'em_aprovacao', 'cancelado');
create type public.priority_level as enum ('baixa', 'normal', 'alta', 'urgente');
create type public.transaction_type as enum ('income', 'expense', 'transfer_in', 'transfer_out');
create type public.transaction_status as enum ('pending', 'paid', 'cancelled');
create type public.lead_stage as enum ('novo', 'primeiro_contato', 'reuniao', 'diagnostico', 'proposta', 'negociacao', 'fechado', 'perdido');
create type public.approval_status as enum ('pending', 'approved', 'changes_requested');

-- Organizações e pessoas ---------------------------------------------------------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 160),
  slug text unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  logo_url text,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 160),
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.team_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  name text not null check (char_length(name) between 1 and 160),
  role_title text,
  skills text,
  photo_url text,
  legacy_id text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, legacy_id)
);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 160),
  company text,
  email text,
  phone text,
  status text not null default 'ativo' check (status in ('ativo', 'pausado', 'encerrado')),
  category text not null default 'servico' check (category in ('servico', 'projeto')),
  services text[] not null default '{}',
  start_date date,
  logo_url text,
  notes text,
  owner_ids uuid[] not null default '{}',
  legacy_id text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, legacy_id)
);
create unique index clients_org_name_key on public.clients (organization_id, lower(name)) where archived_at is null;

-- Dados contratuais e fiscais ficam separados para o RLS financeiro.
create table public.client_contracts (
  client_id uuid primary key references public.clients (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  contract_value numeric(14, 2) check (contract_value >= 0),
  payment_method text,
  tax_id text,
  contact_name text,
  contract_file_path text,
  contract_url text,
  updated_at timestamptz not null default now()
);

create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  -- Aponta para profiles (que acompanha auth.users) para a API poder trazer o nome junto.
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.org_role not null default 'collaborator',
  status public.member_status not null default 'active',
  can_view_finance boolean not null default false,
  client_id uuid references public.clients (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (organization_id, user_id),
  check (role <> 'client' or client_id is not null)
);
create index organization_members_user_idx on public.organization_members (user_id) where status = 'active';

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role public.org_role not null default 'collaborator',
  client_id uuid references public.clients (id) on delete cascade,
  can_view_finance boolean not null default false,
  token uuid not null unique default gen_random_uuid(),
  invited_by uuid references auth.users (id) on delete set null,
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  check (role <> 'owner'),
  check (role <> 'client' or client_id is not null)
);
create index invitations_email_idx on public.invitations (lower(email)) where accepted_at is null;

-- Operação ------------------------------------------------------------------
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid references public.clients (id) on delete set null,
  name text not null check (char_length(name) between 1 and 160),
  description text,
  category text,
  status public.work_status not null default 'pendente',
  priority public.priority_level not null default 'normal',
  start_date date,
  deadline date,
  owner_ids uuid[] not null default '{}',
  legacy_id text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, legacy_id),
  check (deadline is null or start_date is null or deadline >= start_date)
);
create index projects_org_client_idx on public.projects (organization_id, client_id);

create table public.project_deliverables (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  status public.work_status not null default 'pendente',
  due_date date,
  position int not null default 0,
  legacy_id text,
  created_at timestamptz not null default now(),
  unique (organization_id, legacy_id)
);

-- Demandas (tarefas). "Atrasado" não é gravado: vem de prazo, horário e status.
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid references public.clients (id) on delete set null,
  project_id uuid references public.projects (id) on delete set null,
  deliverable_id uuid references public.project_deliverables (id) on delete set null,
  briefing_id uuid,
  assigned_to uuid references public.team_members (id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  description text,
  category text,
  status public.work_status not null default 'pendente',
  priority public.priority_level not null default 'normal',
  deadline date,
  deadline_time time,
  checklist jsonb not null default '[]'::jsonb,
  editorial jsonb,
  reference_url text,
  completed_at timestamptz,
  legacy_id text,
  archived_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, legacy_id),
  check (deadline_time is null or deadline is not null)
);
create index tasks_org_deadline_idx on public.tasks (organization_id, deadline) where archived_at is null;
create index tasks_org_status_idx on public.tasks (organization_id, status);
create index tasks_project_idx on public.tasks (project_id);
create index tasks_assigned_idx on public.tasks (assigned_to);

create table public.task_comments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  task_id uuid not null references public.tasks (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid references public.clients (id) on delete set null,
  title text not null check (char_length(title) between 1 and 160),
  event_date date not null,
  event_time time,
  notes text,
  legacy_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, legacy_id)
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  company text not null check (char_length(company) between 1 and 160),
  contact text,
  service text,
  stage public.lead_stage not null default 'novo',
  value numeric(14, 2) check (value >= 0),
  owner_id uuid references public.team_members (id) on delete set null,
  next_contact date,
  next_time time,
  notes text,
  client_id uuid references public.clients (id) on delete set null,
  legacy_id text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, legacy_id)
);

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid references public.clients (id) on delete set null,
  name text not null check (char_length(name) between 1 and 160),
  platform text,
  status text not null default 'ativa' check (status in ('ativa', 'pausada', 'encerrada', 'planejada')),
  start_date date,
  end_date date,
  impressions bigint check (impressions >= 0),
  clicks bigint check (clicks >= 0),
  leads bigint check (leads >= 0),
  conversions bigint check (conversions >= 0),
  legacy_id text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, legacy_id)
);

-- Verba e investimento de mídia ficam no escopo financeiro.
create table public.campaign_costs (
  campaign_id uuid primary key references public.campaigns (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  budget numeric(14, 2) check (budget >= 0),
  investment numeric(14, 2) check (investment >= 0),
  updated_at timestamptz not null default now()
);

create table public.landing_pages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid references public.clients (id) on delete set null,
  project_id uuid references public.projects (id) on delete set null,
  name text not null check (char_length(name) between 1 and 160),
  url text check (url is null or url ~* '^https?://'),
  status public.work_status not null default 'pendente',
  published_at date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.briefings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid references public.clients (id) on delete set null,
  project_id uuid references public.projects (id) on delete set null,
  client_name text not null check (char_length(client_name) between 1 and 160),
  title text not null check (char_length(title) between 1 and 160),
  types text[] not null check (types <@ array['landing', 'social', 'traffic', 'identity'] and cardinality(types) > 0),
  token text not null unique default rtrim(replace(replace(encode(extensions.gen_random_bytes(18), 'base64'), '+', '-'), '/', '_'), '='),
  message text check (char_length(message) <= 1200),
  expires_at date,
  sent_at timestamptz not null default now(),
  responded_at timestamptz,
  reviewed_at timestamptz,
  closed_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.tasks add constraint tasks_briefing_fk foreign key (briefing_id) references public.briefings (id) on delete set null;

create table public.briefing_responses (
  id uuid primary key default gen_random_uuid(),
  briefing_id uuid not null unique references public.briefings (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  answers jsonb not null,
  respondent_name text check (char_length(respondent_name) <= 160),
  respondent_email text check (char_length(respondent_email) <= 200),
  submitted_at timestamptz not null default now()
);

create table public.approvals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid references public.clients (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  task_id uuid references public.tasks (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  description text,
  file_path text,
  link_url text,
  status public.approval_status not null default 'pending',
  requested_by uuid references auth.users (id) on delete set null,
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  decision_comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Financeiro ----------------------------------------------------------------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid references public.clients (id) on delete set null,
  project_id uuid references public.projects (id) on delete set null,
  partner_id uuid references public.team_members (id) on delete set null,
  description text not null check (char_length(description) between 1 and 200),
  type public.transaction_type not null,
  amount numeric(14, 2) not null check (amount >= 0),
  category text,
  status public.transaction_status not null default 'pending',
  due_date date,
  payment_date date,
  method text,
  invoice_ref text,
  legacy_source text,
  legacy_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, legacy_source, legacy_id),
  check (status <> 'paid' or payment_date is not null or due_date is not null)
);
create index transactions_org_due_idx on public.transactions (organization_id, due_date);
create index transactions_org_status_idx on public.transactions (organization_id, status, type);

create table public.finance_settings (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  pix_key text,
  receiver_name text,
  invoice_notes text,
  updated_at timestamptz not null default now()
);

-- Avisos e auditoria ---------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  message text,
  link text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, is_read, created_at desc);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  summary text,
  created_at timestamptz not null default now()
);
create index audit_logs_org_idx on public.audit_logs (organization_id, created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);

-- updated_at automático ------------------------------------------------------
create or replace function app.touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['organizations', 'profiles', 'team_members', 'clients', 'client_contracts', 'projects', 'tasks', 'events', 'leads', 'campaigns', 'campaign_costs', 'landing_pages', 'briefings', 'approvals', 'transactions', 'finance_settings']
  loop
    execute format('create trigger touch_updated_at before update on public.%I for each row execute function app.touch_updated_at()', t);
  end loop;
end $$;
