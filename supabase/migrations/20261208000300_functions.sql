-- Cadastro por convite, organização, briefings públicos, avisos, auditoria, storage e realtime.

-- Cadastro por convite -------------------------------------------------------------
-- O cadastro público fica bloqueado: só entra quem tem convite pendente.
-- Exceção única: o primeiro usuário, quando ainda não existe nenhuma organização (criação do owner inicial).
create or replace function app.enforce_invitation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.organizations) and not exists (
    select 1 from public.invitations i
    where lower(i.email) = lower(new.email) and i.accepted_at is null and i.expires_at > now()
  ) then
    raise exception 'Cadastro disponível apenas por convite.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger enforce_invitation before insert on auth.users for each row execute function app.enforce_invitation();

-- Perfil e filiações automáticas para quem chega por convite.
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
    insert into public.organization_members (organization_id, user_id, role, client_id, can_view_finance)
    values (invite.organization_id, new.id, invite.role, invite.client_id, invite.can_view_finance)
    on conflict (organization_id, user_id) do nothing;
    update public.invitations set accepted_at = now() where id = invite.id;
  end loop;
  return new;
end $$;
create trigger handle_new_user after insert on auth.users for each row execute function app.handle_new_user();

-- Dados públicos do convite para a tela de cadastro (sem expor outros convites).
create or replace function public.get_invitation(invite_token uuid) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('email', i.email, 'role', i.role, 'organization', o.name, 'expired', i.expires_at <= now(), 'accepted', i.accepted_at is not null)
  from public.invitations i join public.organizations o on o.id = i.organization_id
  where i.token = invite_token
$$;

-- Convite para quem já tem conta: entra na organização com o mesmo e-mail.
create or replace function public.accept_invitation(invite_token uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare invite public.invitations; user_email text;
begin
  select email into user_email from auth.users where id = auth.uid();
  select * into invite from public.invitations where token = invite_token and accepted_at is null and expires_at > now();
  if invite.id is null then raise exception 'Convite inválido ou expirado.' using errcode = '22023'; end if;
  if lower(invite.email) <> lower(coalesce(user_email, '')) then raise exception 'Este convite é para outro e-mail.' using errcode = '42501'; end if;
  insert into public.organization_members (organization_id, user_id, role, client_id, can_view_finance)
  values (invite.organization_id, auth.uid(), invite.role, invite.client_id, invite.can_view_finance)
  on conflict (organization_id, user_id) do update set role = excluded.role, client_id = excluded.client_id, status = 'active';
  update public.invitations set accepted_at = now() where id = invite.id;
  return invite.organization_id;
end $$;

-- Primeira organização: quem cria vira owner, ganha perfil de equipe e configurações financeiras.
create or replace function public.create_organization(org_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare new_org uuid; person text;
begin
  if auth.uid() is null then raise exception 'Entre para criar a organização.' using errcode = '42501'; end if;
  if char_length(coalesce(trim(org_name), '')) not between 1 and 160 then raise exception 'Informe o nome da organização.' using errcode = '22023'; end if;
  insert into public.organizations (name) values (trim(org_name)) returning id into new_org;
  insert into public.organization_members (organization_id, user_id, role) values (new_org, auth.uid(), 'owner');
  select coalesce(nullif(full_name, ''), 'Owner') into person from public.profiles where id = auth.uid();
  insert into public.team_members (organization_id, user_id, name, role_title) values (new_org, auth.uid(), coalesce(person, 'Owner'), 'Owner');
  insert into public.finance_settings (organization_id) values (new_org);
  return new_org;
end $$;

-- Toda organização mantém pelo menos um owner ativo.
create or replace function app.keep_an_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'owner' and (tg_op = 'DELETE' or new.role <> 'owner' or new.status <> 'active')
     and not exists (select 1 from public.organization_members m where m.organization_id = old.organization_id and m.role = 'owner' and m.status = 'active' and m.id <> old.id) then
    raise exception 'A organização precisa de pelo menos um owner ativo.' using errcode = '23514';
  end if;
  return coalesce(new, old);
end $$;
create trigger keep_an_owner before update or delete on public.organization_members for each row execute function app.keep_an_owner();

-- Briefings públicos ---------------------------------------------------------------
create or replace function public.get_public_briefing(briefing_token text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'title', b.title, 'client_name', b.client_name, 'types', b.types, 'message', b.message,
    'expires_at', b.expires_at, 'organization', o.name,
    'state', case when b.closed_at is not null then 'closed'
                  when exists (select 1 from public.briefing_responses r where r.briefing_id = b.id) then 'answered'
                  when b.expires_at is not null and b.expires_at < (now() at time zone 'America/Sao_Paulo')::date then 'expired'
                  else 'open' end)
  from public.briefings b join public.organizations o on o.id = b.organization_id
  where b.token = briefing_token
$$;

create or replace function public.submit_briefing_response(briefing_token text, response_answers jsonb, name text default null, email text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare target public.briefings;
begin
  select * into target from public.briefings where token = briefing_token for update;
  if target.id is null then raise exception 'Briefing não encontrado.' using errcode = 'P0002'; end if;
  if target.closed_at is not null or (target.expires_at is not null and target.expires_at < (now() at time zone 'America/Sao_Paulo')::date) then
    raise exception 'Este briefing não aceita mais respostas.' using errcode = '42501';
  end if;
  if exists (select 1 from public.briefing_responses where briefing_id = target.id) then
    raise exception 'Este briefing já foi respondido.' using errcode = '23505';
  end if;
  if jsonb_typeof(response_answers) <> 'object' or octet_length(response_answers::text) > 60000 then
    raise exception 'Respostas inválidas.' using errcode = '22023';
  end if;
  insert into public.briefing_responses (briefing_id, organization_id, answers, respondent_name, respondent_email)
  values (target.id, target.organization_id, response_answers, left(trim(name), 160), left(trim(email), 200));
  update public.briefings set responded_at = now() where id = target.id;
end $$;

revoke all on function public.get_public_briefing(text) from public;
revoke all on function public.submit_briefing_response(text, jsonb, text, text) from public;
grant execute on function public.get_public_briefing(text) to anon, authenticated;
grant execute on function public.submit_briefing_response(text, jsonb, text, text) to anon, authenticated;
grant execute on function public.get_invitation(uuid) to anon, authenticated;
grant execute on function public.accept_invitation(uuid) to authenticated;
grant execute on function public.create_organization(text) to authenticated;

-- Avisos automáticos ---------------------------------------------------------------
create or replace function app.notify_roles(org uuid, roles public.org_role[], title text, message text, link text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (organization_id, user_id, title, message, link)
  select org, m.user_id, title, message, link from public.organization_members m
  where m.organization_id = org and m.status = 'active' and m.role = any(roles) and m.user_id is distinct from auth.uid()
$$;

create or replace function app.notify_events() returns trigger
language plpgsql security definer set search_path = '' as $$
declare target_user uuid; briefing_title text;
begin
  if tg_table_name = 'briefing_responses' then
    select title into briefing_title from public.briefings where id = new.briefing_id;
    perform app.notify_roles(new.organization_id, array['owner', 'admin', 'manager']::public.org_role[], 'Briefing respondido', briefing_title, '/briefings/' || new.briefing_id);
  elsif tg_table_name = 'tasks' then
    -- Cada tabela tem colunas próprias: as condições ficam aninhadas para não ler campos inexistentes.
    if new.assigned_to is distinct from old.assigned_to and new.assigned_to is not null then
      select user_id into target_user from public.team_members where id = new.assigned_to;
      if target_user is not null and target_user is distinct from auth.uid() then
        insert into public.notifications (organization_id, user_id, title, message, link) values (new.organization_id, target_user, 'Nova demanda atribuída', new.title, '/demandas?tarefa=' || new.id);
      end if;
    end if;
  elsif tg_table_name = 'approvals' then
    if new.status is distinct from old.status and new.requested_by is not null and new.requested_by is distinct from auth.uid() then
      insert into public.notifications (organization_id, user_id, title, message, link)
      values (new.organization_id, new.requested_by, case new.status when 'approved' then 'Material aprovado' else 'Ajustes solicitados' end, new.title, '/aprovacoes');
    end if;
  end if;
  return new;
end $$;
create trigger notify_briefing_response after insert on public.briefing_responses for each row execute function app.notify_events();
create trigger notify_task_assignment after update of assigned_to on public.tasks for each row execute function app.notify_events();
create trigger notify_approval_decision after update of status on public.approvals for each row execute function app.notify_events();

-- Auditoria -----------------------------------------------------------------------
create or replace function app.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare row_data jsonb := to_jsonb(coalesce(new, old));
begin
  insert into public.audit_logs (organization_id, user_id, action, entity_type, entity_id, summary)
  values ((row_data ->> 'organization_id')::uuid, auth.uid(), lower(tg_op), tg_table_name, (row_data ->> 'id')::uuid,
          left(coalesce(row_data ->> 'title', row_data ->> 'name', row_data ->> 'description', row_data ->> 'company', row_data ->> 'email'), 200));
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['clients', 'projects', 'tasks', 'transactions', 'leads', 'briefings', 'approvals', 'organization_members', 'invitations', 'campaigns', 'landing_pages', 'events']
  loop
    execute format('create trigger audit_changes after insert or update or delete on public.%I for each row execute function app.audit()', t);
  end loop;
end $$;

-- Storage: arquivos privados por organização (caminho começa pelo id da organização) ---------
insert into storage.buckets (id, name, public) values ('org-files', 'org-files', false) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true) on conflict (id) do nothing;

create policy org_files_select on storage.objects for select to authenticated
  using (bucket_id = 'org-files' and app.is_member(((storage.foldername(name))[1])::uuid));
create policy org_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'org-files' and app.is_staff(((storage.foldername(name))[1])::uuid));
create policy org_files_update on storage.objects for update to authenticated
  using (bucket_id = 'org-files' and app.can_manage(((storage.foldername(name))[1])::uuid));
create policy org_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'org-files' and app.can_manage(((storage.foldername(name))[1])::uuid));
create policy avatars_write on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- Realtime: atualizações ao vivo onde a equipe trabalha junto ------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.tasks, public.notifications, public.briefings, public.briefing_responses, public.approvals;
  end if;
end $$;
