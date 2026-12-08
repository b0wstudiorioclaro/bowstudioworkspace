-- Autorização efetiva: Row Level Security em todas as tabelas de negócio.
-- Perfis: owner (tudo), admin (operação), manager (equipe e projetos), collaborator (tarefas atribuídas), client (o próprio cliente).
-- Finanças, contratos e custos de mídia exigem owner ou a permissão can_view_finance.

grant usage on schema app to anon, authenticated;

-- Funções auxiliares (security definer para ler a filiação sem recursão de RLS).
create or replace function app.member_role(org uuid) returns public.org_role
language sql stable security definer set search_path = '' as $$
  select m.role from public.organization_members m
  where m.organization_id = org and m.user_id = auth.uid() and m.status = 'active'
$$;

create or replace function app.has_role(org uuid, roles public.org_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(app.member_role(org) = any(roles), false)
$$;

create or replace function app.is_member(org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.member_role(org) is not null
$$;

create or replace function app.is_staff(org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.has_role(org, array['owner', 'admin', 'manager', 'collaborator']::public.org_role[])
$$;

create or replace function app.can_manage(org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.has_role(org, array['owner', 'admin', 'manager']::public.org_role[])
$$;

create or replace function app.is_admin(org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.has_role(org, array['owner', 'admin']::public.org_role[])
$$;

create or replace function app.can_finance(org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = org and m.user_id = auth.uid() and m.status = 'active'
      and (m.role = 'owner' or (m.can_view_finance and m.role in ('admin', 'manager')))
  )
$$;

create or replace function app.member_client(org uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select m.client_id from public.organization_members m
  where m.organization_id = org and m.user_id = auth.uid() and m.status = 'active' and m.role = 'client'
$$;

create or replace function app.my_team_ids(org uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(t.id), '{}') from public.team_members t
  where t.organization_id = org and t.user_id = auth.uid()
$$;

create or replace function app.shares_org(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_members a
    join public.organization_members b on b.organization_id = a.organization_id
    where a.user_id = auth.uid() and a.status = 'active' and b.user_id = other
  )
$$;

grant execute on all functions in schema app to anon, authenticated;

-- Liga o RLS em todas as tabelas ----------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['organizations', 'profiles', 'team_members', 'clients', 'client_contracts', 'organization_members', 'invitations', 'projects', 'project_deliverables', 'tasks', 'task_comments', 'events', 'leads', 'campaigns', 'campaign_costs', 'landing_pages', 'briefings', 'briefing_responses', 'approvals', 'transactions', 'finance_settings', 'notifications', 'audit_logs']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
  end loop;
end $$;

-- Organização e pessoas -----------------------------------------------------------
create policy organizations_select on public.organizations for select to authenticated using (app.is_member(id));
create policy organizations_update on public.organizations for update to authenticated using (app.has_role(id, array['owner']::public.org_role[])) with check (app.has_role(id, array['owner']::public.org_role[]));

create policy profiles_select on public.profiles for select to authenticated using (id = auth.uid() or app.shares_org(id));
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy members_select on public.organization_members for select to authenticated using (user_id = auth.uid() or app.is_staff(organization_id));
create policy members_insert on public.organization_members for insert to authenticated with check (app.has_role(organization_id, array['owner']::public.org_role[]) and role <> 'owner');
create policy members_update on public.organization_members for update to authenticated
  using (app.has_role(organization_id, array['owner']::public.org_role[]) and user_id <> auth.uid())
  with check (app.has_role(organization_id, array['owner']::public.org_role[]) and user_id <> auth.uid());
create policy members_delete on public.organization_members for delete to authenticated using (app.has_role(organization_id, array['owner']::public.org_role[]) and user_id <> auth.uid());

create policy invitations_all on public.invitations for all to authenticated
  using (app.has_role(organization_id, array['owner']::public.org_role[]))
  with check (app.has_role(organization_id, array['owner']::public.org_role[]));

create policy team_select on public.team_members for select to authenticated using (app.is_staff(organization_id));
create policy team_write on public.team_members for all to authenticated using (app.can_manage(organization_id)) with check (app.can_manage(organization_id));

-- Clientes ----------------------------------------------------------------------
create policy clients_select on public.clients for select to authenticated
  using (app.is_staff(organization_id) or id = app.member_client(organization_id));
create policy clients_insert on public.clients for insert to authenticated with check (app.is_admin(organization_id));
create policy clients_update on public.clients for update to authenticated using (app.is_admin(organization_id)) with check (app.is_admin(organization_id));
create policy clients_delete on public.clients for delete to authenticated using (app.is_admin(organization_id));

create policy contracts_all on public.client_contracts for all to authenticated using (app.can_finance(organization_id)) with check (app.can_finance(organization_id));

-- Projetos e entregáveis -------------------------------------------------------------
create policy projects_select on public.projects for select to authenticated
  using (app.is_staff(organization_id) or (client_id is not null and client_id = app.member_client(organization_id)));
create policy projects_write on public.projects for insert to authenticated with check (app.can_manage(organization_id));
create policy projects_update on public.projects for update to authenticated using (app.can_manage(organization_id)) with check (app.can_manage(organization_id));
create policy projects_delete on public.projects for delete to authenticated using (app.is_admin(organization_id));

create policy deliverables_select on public.project_deliverables for select to authenticated
  using (app.is_staff(organization_id) or exists (select 1 from public.projects p where p.id = project_id and p.client_id = app.member_client(p.organization_id)));
create policy deliverables_write on public.project_deliverables for all to authenticated using (app.can_manage(organization_id)) with check (app.can_manage(organization_id));

-- Demandas: colaborador vê e executa só as atribuídas a ele.
create policy tasks_select on public.tasks for select to authenticated using (
  app.can_manage(organization_id)
  or (app.has_role(organization_id, array['collaborator']::public.org_role[]) and assigned_to = any(app.my_team_ids(organization_id)))
  or (app.member_client(organization_id) is not null and (client_id = app.member_client(organization_id)
      or exists (select 1 from public.projects p where p.id = project_id and p.client_id = app.member_client(p.organization_id))))
);
create policy tasks_insert on public.tasks for insert to authenticated with check (app.can_manage(organization_id));
create policy tasks_update on public.tasks for update to authenticated
  using (app.can_manage(organization_id) or (app.has_role(organization_id, array['collaborator']::public.org_role[]) and assigned_to = any(app.my_team_ids(organization_id))))
  with check (app.can_manage(organization_id) or (app.has_role(organization_id, array['collaborator']::public.org_role[]) and assigned_to = any(app.my_team_ids(organization_id))));
create policy tasks_delete on public.tasks for delete to authenticated using (app.can_manage(organization_id));

create policy comments_select on public.task_comments for select to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id));
create policy comments_insert on public.task_comments for insert to authenticated
  with check (user_id = auth.uid() and app.is_member(organization_id) and exists (select 1 from public.tasks t where t.id = task_id and t.organization_id = organization_id));
create policy comments_delete on public.task_comments for delete to authenticated using (user_id = auth.uid() or app.is_admin(organization_id));

-- Agenda, CRM, campanhas e landing pages ----------------------------------------------
create policy events_select on public.events for select to authenticated using (app.is_staff(organization_id));
create policy events_write on public.events for all to authenticated using (app.can_manage(organization_id)) with check (app.can_manage(organization_id));

create policy leads_select on public.leads for select to authenticated using (app.can_manage(organization_id));
create policy leads_write on public.leads for all to authenticated using (app.is_admin(organization_id)) with check (app.is_admin(organization_id));

create policy campaigns_select on public.campaigns for select to authenticated
  using (app.is_staff(organization_id) or (client_id is not null and client_id = app.member_client(organization_id)));
create policy campaigns_write on public.campaigns for all to authenticated using (app.can_manage(organization_id)) with check (app.can_manage(organization_id));
create policy campaign_costs_all on public.campaign_costs for all to authenticated using (app.can_finance(organization_id)) with check (app.can_finance(organization_id));

create policy landing_select on public.landing_pages for select to authenticated
  using (app.is_staff(organization_id) or (client_id is not null and client_id = app.member_client(organization_id)));
create policy landing_write on public.landing_pages for all to authenticated using (app.can_manage(organization_id)) with check (app.can_manage(organization_id));

-- Briefings: as respostas públicas entram só pela função submit_briefing_response.
create policy briefings_select on public.briefings for select to authenticated using (app.is_staff(organization_id));
create policy briefings_write on public.briefings for all to authenticated using (app.can_manage(organization_id)) with check (app.can_manage(organization_id));
create policy responses_select on public.briefing_responses for select to authenticated using (app.is_staff(organization_id));
create policy responses_delete on public.briefing_responses for delete to authenticated using (app.can_manage(organization_id));

-- Aprovações: o cliente decide as do próprio cliente.
create policy approvals_select on public.approvals for select to authenticated
  using (app.is_staff(organization_id) or (client_id is not null and client_id = app.member_client(organization_id)));
create policy approvals_insert on public.approvals for insert to authenticated with check (app.can_manage(organization_id));
create policy approvals_update on public.approvals for update to authenticated
  using (app.can_manage(organization_id) or (client_id is not null and client_id = app.member_client(organization_id)))
  with check (app.can_manage(organization_id) or (client_id is not null and client_id = app.member_client(organization_id)));
create policy approvals_delete on public.approvals for delete to authenticated using (app.can_manage(organization_id));

-- Financeiro ------------------------------------------------------------------
create policy transactions_all on public.transactions for all to authenticated using (app.can_finance(organization_id)) with check (app.can_finance(organization_id));
create policy finance_settings_all on public.finance_settings for all to authenticated using (app.can_finance(organization_id)) with check (app.can_finance(organization_id));

-- Avisos e auditoria ----------------------------------------------------------------
create policy notifications_select on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_update on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_delete on public.notifications for delete to authenticated using (user_id = auth.uid());
create policy audit_select on public.audit_logs for select to authenticated using (app.is_admin(organization_id));

-- Campos que cada papel pode alterar -------------------------------------------------
-- Colaborador muda só o andamento da própria demanda; cliente só decide a aprovação.
create or replace function app.guard_limited_updates() returns trigger
language plpgsql security definer set search_path = '' as $$
declare role_name public.org_role := app.member_role(new.organization_id);
begin
  if auth.uid() is null then return new; end if;
  if tg_table_name = 'tasks' and role_name = 'collaborator' then
    if (to_jsonb(new) - array['status', 'checklist', 'completed_at', 'updated_at']) <> (to_jsonb(old) - array['status', 'checklist', 'completed_at', 'updated_at']) then
      raise exception 'Colaboradores alteram apenas status e checklist das demandas atribuídas.' using errcode = '42501';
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
create trigger guard_task_updates before update on public.tasks for each row execute function app.guard_limited_updates();
create trigger guard_approval_updates before update on public.approvals for each row execute function app.guard_limited_updates();
