-- Sócios e acesso por área.
-- * Vários sócios (role owner): todos veem e editam tudo e decidem o acesso das outras pessoas.
-- * Equipe (admin, manager, collaborator): o acesso vem de organization_members.access, um mapa área -> 'none' | 'view' | 'edit'.
-- * Cliente: regras de antes (só o próprio cliente).
-- Áreas: demandas, clientes, briefings, agenda, social, trafego, landing, crm, financeiro, equipe.
-- Espelho na interface: src/utils/permissions.ts.

-- Colunas ------------------------------------------------------------------------
alter table public.organization_members add column access jsonb not null default '{}'::jsonb;
alter table public.organization_members add constraint organization_members_access_object check (jsonb_typeof(access) = 'object');
alter table public.invitations add column access jsonb not null default '{}'::jsonb;
alter table public.invitations add constraint invitations_access_object check (jsonb_typeof(access) = 'object');

-- Convite de sócio passa a ser permitido (antes: check (role <> 'owner')).
do $$
declare c text;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.invitations'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%<> ''owner''%'
  loop
    execute format('alter table public.invitations drop constraint %I', c);
  end loop;
end $$;

-- Quem já está na equipe mantém o acesso equivalente ao papel atual (equipe passa a ver todas as demandas).
create or replace function app.default_access(role public.org_role, finance boolean) returns jsonb
language sql immutable set search_path = '' as $$
  select case role
    when 'admin' then jsonb_build_object('demandas', 'edit', 'clientes', 'edit', 'briefings', 'edit', 'agenda', 'edit', 'social', 'edit',
      'trafego', 'edit', 'landing', 'edit', 'crm', 'edit', 'equipe', 'edit', 'financeiro', case when finance then 'edit' else 'none' end)
    when 'manager' then jsonb_build_object('demandas', 'edit', 'clientes', 'view', 'briefings', 'edit', 'agenda', 'edit', 'social', 'edit',
      'trafego', 'edit', 'landing', 'edit', 'crm', 'view', 'equipe', 'edit', 'financeiro', case when finance then 'edit' else 'none' end)
    when 'collaborator' then jsonb_build_object('demandas', 'edit', 'clientes', 'view', 'briefings', 'view', 'agenda', 'edit', 'social', 'edit',
      'trafego', 'view', 'landing', 'view', 'crm', 'none', 'equipe', 'view', 'financeiro', 'none')
    else '{}'::jsonb end
$$;
update public.organization_members set access = app.default_access(role, can_view_finance) where access = '{}'::jsonb and role in ('admin', 'manager', 'collaborator');
update public.invitations set access = app.default_access(role, can_view_finance) where access = '{}'::jsonb and role in ('admin', 'manager', 'collaborator') and accepted_at is null;

-- Funções de acesso ------------------------------------------------------------------
-- 0 = sem acesso, 1 = ver, 2 = ver e editar. Sócio = 2 em tudo; cliente = 0 (tem regras próprias).
create or replace function app.access_level(org uuid, area text) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case when m.role = 'owner' then 2
                when m.role = 'client' then 0
                else case m.access ->> area when 'edit' then 2 when 'view' then 1 else 0 end end
    from public.organization_members m
    where m.organization_id = org and m.user_id = auth.uid() and m.status = 'active'
  ), 0)
$$;

create or replace function app.can_view(org uuid, area text) returns boolean
language sql stable security definer set search_path = '' as $$ select app.access_level(org, area) >= 1 $$;

create or replace function app.can_edit(org uuid, area text) returns boolean
language sql stable security definer set search_path = '' as $$ select app.access_level(org, area) >= 2 $$;

create or replace function app.is_owner(org uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select app.has_role(org, array['owner']::public.org_role[]) $$;

-- Mantém o nome usado em outras políticas: financeiro agora é uma área.
create or replace function app.can_finance(org uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select app.can_view(org, 'financeiro') $$;

grant execute on function app.access_level(uuid, text), app.can_view(uuid, text), app.can_edit(uuid, text), app.is_owner(uuid), app.default_access(public.org_role, boolean) to authenticated;

-- Políticas ------------------------------------------------------------------------
drop policy members_insert on public.organization_members;
create policy members_insert on public.organization_members for insert to authenticated with check (app.is_owner(organization_id));

drop policy team_write on public.team_members;
create policy team_write on public.team_members for all to authenticated using (app.can_edit(organization_id, 'equipe')) with check (app.can_edit(organization_id, 'equipe'));

-- Clientes: os nomes aparecem nas demandas, então a equipe lê; editar exige a área.
drop policy clients_insert on public.clients;
drop policy clients_update on public.clients;
drop policy clients_delete on public.clients;
create policy clients_insert on public.clients for insert to authenticated with check (app.can_edit(organization_id, 'clientes'));
create policy clients_update on public.clients for update to authenticated using (app.can_edit(organization_id, 'clientes')) with check (app.can_edit(organization_id, 'clientes'));
create policy clients_delete on public.clients for delete to authenticated using (app.can_edit(organization_id, 'clientes'));

drop policy contracts_all on public.client_contracts;
create policy contracts_select on public.client_contracts for select to authenticated using (app.can_view(organization_id, 'financeiro'));
create policy contracts_write on public.client_contracts for all to authenticated using (app.can_edit(organization_id, 'financeiro')) with check (app.can_edit(organization_id, 'financeiro'));

-- Projetos, entregáveis, demandas e aprovações: área "demandas".
drop policy projects_select on public.projects;
drop policy projects_write on public.projects;
drop policy projects_update on public.projects;
drop policy projects_delete on public.projects;
create policy projects_select on public.projects for select to authenticated
  using (app.can_view(organization_id, 'demandas') or (client_id is not null and client_id = app.member_client(organization_id)));
create policy projects_insert on public.projects for insert to authenticated with check (app.can_edit(organization_id, 'demandas'));
create policy projects_update on public.projects for update to authenticated using (app.can_edit(organization_id, 'demandas')) with check (app.can_edit(organization_id, 'demandas'));
create policy projects_delete on public.projects for delete to authenticated using (app.can_edit(organization_id, 'demandas'));

drop policy deliverables_select on public.project_deliverables;
drop policy deliverables_write on public.project_deliverables;
create policy deliverables_select on public.project_deliverables for select to authenticated
  using (app.can_view(organization_id, 'demandas') or exists (select 1 from public.projects p where p.id = project_id and p.client_id = app.member_client(p.organization_id)));
create policy deliverables_write on public.project_deliverables for all to authenticated using (app.can_edit(organization_id, 'demandas')) with check (app.can_edit(organization_id, 'demandas'));

-- Demandas: a pessoa sempre vê e move as atribuídas a ela, mesmo sem a área.
drop policy tasks_select on public.tasks;
drop policy tasks_insert on public.tasks;
drop policy tasks_update on public.tasks;
drop policy tasks_delete on public.tasks;
create policy tasks_select on public.tasks for select to authenticated using (
  app.can_view(organization_id, 'demandas')
  or (app.is_staff(organization_id) and assigned_to = any(app.my_team_ids(organization_id)))
  or (app.member_client(organization_id) is not null and (client_id = app.member_client(organization_id)
      or exists (select 1 from public.projects p where p.id = project_id and p.client_id = app.member_client(p.organization_id))))
);
create policy tasks_insert on public.tasks for insert to authenticated with check (app.can_edit(organization_id, 'demandas'));
create policy tasks_update on public.tasks for update to authenticated
  using (app.can_edit(organization_id, 'demandas') or (app.is_staff(organization_id) and assigned_to = any(app.my_team_ids(organization_id))))
  with check (app.can_edit(organization_id, 'demandas') or (app.is_staff(organization_id) and assigned_to = any(app.my_team_ids(organization_id))));
create policy tasks_delete on public.tasks for delete to authenticated using (app.can_edit(organization_id, 'demandas'));

drop policy approvals_select on public.approvals;
drop policy approvals_insert on public.approvals;
drop policy approvals_update on public.approvals;
drop policy approvals_delete on public.approvals;
create policy approvals_select on public.approvals for select to authenticated
  using (app.can_view(organization_id, 'demandas') or (client_id is not null and client_id = app.member_client(organization_id)));
create policy approvals_insert on public.approvals for insert to authenticated with check (app.can_edit(organization_id, 'demandas'));
create policy approvals_update on public.approvals for update to authenticated
  using (app.can_edit(organization_id, 'demandas') or (client_id is not null and client_id = app.member_client(organization_id)))
  with check (app.can_edit(organization_id, 'demandas') or (client_id is not null and client_id = app.member_client(organization_id)));
create policy approvals_delete on public.approvals for delete to authenticated using (app.can_edit(organization_id, 'demandas'));

-- Agenda, CRM, tráfego, landing pages e briefings.
drop policy events_select on public.events;
drop policy events_write on public.events;
create policy events_select on public.events for select to authenticated using (app.can_view(organization_id, 'agenda'));
create policy events_write on public.events for all to authenticated using (app.can_edit(organization_id, 'agenda')) with check (app.can_edit(organization_id, 'agenda'));

drop policy leads_select on public.leads;
drop policy leads_write on public.leads;
create policy leads_select on public.leads for select to authenticated using (app.can_view(organization_id, 'crm'));
create policy leads_write on public.leads for all to authenticated using (app.can_edit(organization_id, 'crm')) with check (app.can_edit(organization_id, 'crm'));

drop policy campaigns_select on public.campaigns;
drop policy campaigns_write on public.campaigns;
create policy campaigns_select on public.campaigns for select to authenticated
  using (app.can_view(organization_id, 'trafego') or (client_id is not null and client_id = app.member_client(organization_id)));
create policy campaigns_write on public.campaigns for all to authenticated using (app.can_edit(organization_id, 'trafego')) with check (app.can_edit(organization_id, 'trafego'));

drop policy campaign_costs_all on public.campaign_costs;
create policy campaign_costs_select on public.campaign_costs for select to authenticated using (app.can_view(organization_id, 'financeiro'));
create policy campaign_costs_write on public.campaign_costs for all to authenticated using (app.can_edit(organization_id, 'financeiro')) with check (app.can_edit(organization_id, 'financeiro'));

drop policy landing_select on public.landing_pages;
drop policy landing_write on public.landing_pages;
create policy landing_select on public.landing_pages for select to authenticated
  using (app.can_view(organization_id, 'landing') or (client_id is not null and client_id = app.member_client(organization_id)));
create policy landing_write on public.landing_pages for all to authenticated using (app.can_edit(organization_id, 'landing')) with check (app.can_edit(organization_id, 'landing'));

drop policy briefings_select on public.briefings;
drop policy briefings_write on public.briefings;
drop policy responses_select on public.briefing_responses;
drop policy responses_delete on public.briefing_responses;
create policy briefings_select on public.briefings for select to authenticated using (app.can_view(organization_id, 'briefings'));
create policy briefings_write on public.briefings for all to authenticated using (app.can_edit(organization_id, 'briefings')) with check (app.can_edit(organization_id, 'briefings'));
create policy responses_select on public.briefing_responses for select to authenticated using (app.can_view(organization_id, 'briefings'));
create policy responses_delete on public.briefing_responses for delete to authenticated using (app.can_edit(organization_id, 'briefings'));

-- Financeiro: ver e editar separados.
drop policy transactions_all on public.transactions;
drop policy finance_settings_all on public.finance_settings;
create policy transactions_select on public.transactions for select to authenticated using (app.can_view(organization_id, 'financeiro'));
create policy transactions_write on public.transactions for all to authenticated using (app.can_edit(organization_id, 'financeiro')) with check (app.can_edit(organization_id, 'financeiro'));
create policy finance_settings_select on public.finance_settings for select to authenticated using (app.can_view(organization_id, 'financeiro'));
create policy finance_settings_write on public.finance_settings for all to authenticated using (app.can_edit(organization_id, 'financeiro')) with check (app.can_edit(organization_id, 'financeiro'));

-- Quem não edita demandas altera só status e checklist das próprias; cliente só decide a aprovação.
create or replace function app.guard_limited_updates() returns trigger
language plpgsql security definer set search_path = '' as $$
declare role_name public.org_role := app.member_role(new.organization_id);
begin
  if auth.uid() is null then return new; end if;
  if tg_table_name = 'tasks' and role_name in ('admin', 'manager', 'collaborator') and not app.can_edit(new.organization_id, 'demandas') then
    if (to_jsonb(new) - array['status', 'checklist', 'completed_at', 'updated_at']) <> (to_jsonb(old) - array['status', 'checklist', 'completed_at', 'updated_at']) then
      raise exception 'Sem permissão de edição em demandas: altere apenas status e checklist das demandas atribuídas a você.' using errcode = '42501';
    end if;
  elsif tg_table_name = 'approvals' and role_name = 'client' then
    if new.status = 'pending' or (to_jsonb(new) - array['status', 'decision_comment', 'decided_by', 'decided_at', 'updated_at']) <> (to_jsonb(old) - array['status', 'decision_comment', 'decided_by', 'decided_at', 'updated_at']) then
      raise exception 'O cliente pode apenas aprovar ou pedir ajustes.' using errcode = '42501';
    end if;
    new.decided_by := auth.uid();
    new.decided_at := now();
  end if;
  return new;
end $$;

-- Cadastro e aceite de convite levam o acesso por área ----------------------------------
create or replace function app.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare invite record;
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  for invite in
    select * from public.invitations
    where lower(email) = lower(new.email) and accepted_at is null and expires_at > now()
  loop
    insert into public.organization_members (organization_id, user_id, role, client_id, can_view_finance, access)
    values (invite.organization_id, new.id, invite.role, invite.client_id, invite.can_view_finance, invite.access)
    on conflict (organization_id, user_id) do nothing;
    if invite.role <> 'client' then
      insert into public.team_members (organization_id, user_id, name)
      select invite.organization_id, new.id, coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1))
      where not exists (select 1 from public.team_members t where t.organization_id = invite.organization_id and t.user_id = new.id);
    end if;
    update public.invitations set accepted_at = now() where id = invite.id;
  end loop;
  return new;
end $$;

create or replace function public.accept_invitation(invite_token uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare invite public.invitations; user_email text;
begin
  select email into user_email from auth.users where id = auth.uid();
  select * into invite from public.invitations where token = invite_token and accepted_at is null and expires_at > now();
  if invite.id is null then raise exception 'Convite inválido ou expirado.' using errcode = '22023'; end if;
  if lower(invite.email) <> lower(coalesce(user_email, '')) then raise exception 'Este convite é para outro e-mail.' using errcode = '42501'; end if;
  insert into public.organization_members (organization_id, user_id, role, client_id, can_view_finance, access)
  values (invite.organization_id, auth.uid(), invite.role, invite.client_id, invite.can_view_finance, invite.access)
  on conflict (organization_id, user_id) do update set role = excluded.role, client_id = excluded.client_id, access = excluded.access, status = 'active';
  if invite.role <> 'client' then
    insert into public.team_members (organization_id, user_id, name)
    select invite.organization_id, auth.uid(), coalesce((select nullif(full_name, '') from public.profiles where id = auth.uid()), split_part(user_email, '@', 1))
    where not exists (select 1 from public.team_members t where t.organization_id = invite.organization_id and t.user_id = auth.uid());
  end if;
  update public.invitations set accepted_at = now() where id = invite.id;
  return invite.organization_id;
end $$;

-- Convite ou filiação de equipe sem mapa de acesso recebe o padrão do papel.
create or replace function app.fill_default_access() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.access = '{}'::jsonb and new.role in ('admin', 'manager', 'collaborator') then
    new.access := app.default_access(new.role, new.can_view_finance);
  end if;
  return new;
end $$;
create trigger fill_default_access before insert on public.invitations for each row execute function app.fill_default_access();
create trigger fill_default_access before insert on public.organization_members for each row execute function app.fill_default_access();

-- Compatibilidade: a antiga flag can_view_finance continua valendo e atualiza a área financeiro.
create or replace function app.sync_finance_flag() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.can_view_finance is distinct from old.can_view_finance and new.access = old.access and new.role in ('admin', 'manager', 'collaborator') then
    new.access := new.access || jsonb_build_object('financeiro', case when new.can_view_finance then 'edit' else 'none' end);
  end if;
  return new;
end $$;
create trigger sync_finance_flag before update on public.invitations for each row execute function app.sync_finance_flag();
create trigger sync_finance_flag before update on public.organization_members for each row execute function app.sync_finance_flag();
