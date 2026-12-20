-- Contratos por serviço, assinatura dos sócios e cadastro automático de cliente e projeto ao assinar.
-- Só acrescenta: os contratos existentes continuam iguais e nada é apagado.

-- 1. Assinatura de cada sócio. Só o próprio sócio grava a sua, pela função abaixo.
create table if not exists public.partner_signatures (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  legal_name text not null check (length(btrim(legal_name)) between 3 and 160),
  tax_id text not null default '' check (length(tax_id) <= 40),
  signature text check (signature is null or (length(signature) <= 180000 and signature ~ '^data:image/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$')),
  authorized_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, user_id),
  check ((signature is null) = (authorized_at is null))
);
alter table public.partner_signatures enable row level security;
revoke all on public.partner_signatures from public, anon, authenticated;
grant select on public.partner_signatures to authenticated;
drop policy if exists partner_signatures_read on public.partner_signatures;
create policy partner_signatures_read on public.partner_signatures for select to authenticated using (app.can_view(organization_id, 'financeiro'));

create or replace function public.save_partner_signature(org uuid, legal_name text, tax_id text, drawing text, authorized boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_owner(org) then raise exception 'Somente os sócios têm assinatura no contrato.'; end if;
  if $2 is null or length(btrim($2)) not between 3 and 160 then raise exception 'Informe seu nome completo.'; end if;
  if drawing is not null and authorized is not true then raise exception 'Autorize o uso da assinatura nos contratos.'; end if;
  insert into public.partner_signatures as p (organization_id, user_id, legal_name, tax_id, signature, authorized_at)
    values (org, auth.uid(), btrim($2), btrim(coalesce($3, '')), drawing, case when drawing is not null then now() end)
  on conflict (organization_id, user_id) do update set legal_name = excluded.legal_name, tax_id = excluded.tax_id,
    signature = excluded.signature, updated_at = now(),
    authorized_at = case when excluded.signature is not distinct from p.signature then p.authorized_at else excluded.authorized_at end;
end $$;

-- 2. Serviço, tipo (projeto ou mensal), dados do modelo e cópia das assinaturas dos sócios na versão enviada.
alter table public.contracts
  add column if not exists service text check (length(btrim(service)) between 1 and 80),
  add column if not exists kind text check (kind in ('projeto', 'servico')),
  add column if not exists project_id uuid references public.projects on delete set null,
  add column if not exists details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object' and length(details::text) <= 60000),
  add column if not exists partners jsonb not null default '[]'::jsonb check (jsonb_typeof(partners) = 'array');
grant insert (service, kind, project_id, details), update (service, kind, project_id, details) on public.contracts to authenticated;

create or replace function app.check_contract_client() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.client_id is not null and not exists (select from public.clients where id = new.client_id and organization_id = new.organization_id)
    then raise exception 'Cliente indisponível.'; end if;
  if new.project_id is not null and not exists (select from public.projects where id = new.project_id and organization_id = new.organization_id)
    then raise exception 'Projeto indisponível.'; end if;
  return new;
end $$;
drop trigger if exists check_contract_client on public.contracts;
create trigger check_contract_client before insert or update of client_id, project_id on public.contracts for each row execute function app.check_contract_client();

-- 3. Contrato assinado vira cliente e, quando for projeto, projeto com as etapas padrão.
-- Reaproveita o cadastro com o mesmo CNPJ/CPF ou nome. Nunca troca um valor já preenchido na cobrança do cliente.
create or replace function app.onboard_contract(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  item public.contracts;
  account public.clients;
  billing public.client_contracts;
  tax text;
  digits text;
  label text;
  day date;
  made uuid;
begin
  select * into item from public.contracts where id = target for update;
  tax := nullif(btrim(coalesce(item.details ->> 'tax_id', '')), '');
  digits := regexp_replace(coalesce(tax, ''), '\D', '', 'g');
  label := case item.service when 'Website institucional' then 'Website' else item.service end;
  day := (coalesce(item.signed_at, now()) at time zone 'America/Sao_Paulo')::date;

  if item.client_id is not null then
    select * into account from public.clients where id = item.client_id;
  end if;
  if account.id is null and length(digits) >= 11 then
    select c.* into account from public.clients c join public.client_contracts b on b.client_id = c.id
      where c.organization_id = item.organization_id and c.archived_at is null and regexp_replace(coalesce(b.tax_id, ''), '\D', '', 'g') = digits limit 1;
  end if;
  if account.id is null then
    select * into account from public.clients c where c.organization_id = item.organization_id and c.archived_at is null
      and lower(left(btrim(item.client_name), 160)) in (lower(c.name), lower(c.company)) order by lower(c.name) = lower(left(btrim(item.client_name), 160)) desc limit 1;
  end if;
  if account.id is null then
    insert into public.clients (organization_id, name, email, category, services, start_date)
      values (item.organization_id, left(btrim(item.client_name), 160), item.signer_email, coalesce(item.kind, 'projeto'),
        case when label is null then '{}'::text[] else array[label] end, day) returning * into account;
  else
    select * into billing from public.client_contracts where client_id = account.id;
    update public.clients c set email = coalesce(nullif(c.email, ''), item.signer_email),
      status = case when c.status = 'encerrado' then 'ativo' else c.status end,
      category = case when item.kind = 'servico' and billing.contract_value is null then 'servico' else c.category end,
      services = case when label is null or exists (select from unnest(c.services) s where lower(s) = lower(label)) then c.services else c.services || label end
      where c.id = account.id;
  end if;

  insert into public.client_contracts as b (client_id, organization_id, contract_value, payment_method, tax_id, contact_name, contract_status, signed_at, expires_at)
    values (account.id, item.organization_id, item.contract_value, nullif(item.payment_method, ''), tax, item.signer_name, 'assinado', day, item.expires_at)
  on conflict (client_id) do update set
    tax_id = coalesce(nullif(b.tax_id, ''), excluded.tax_id), contact_name = coalesce(nullif(b.contact_name, ''), excluded.contact_name),
    payment_method = coalesce(nullif(b.payment_method, ''), excluded.payment_method),
    contract_value = coalesce(b.contract_value, excluded.contract_value),
    contract_status = case when b.contract_value is null or b.contract_value = excluded.contract_value then 'assinado' else b.contract_status end,
    signed_at = case when b.contract_value is null or b.contract_value = excluded.contract_value then excluded.signed_at else b.signed_at end,
    expires_at = case when b.contract_value is null or b.contract_value = excluded.contract_value then excluded.expires_at else b.expires_at end;

  made := item.project_id;
  if item.kind = 'projeto' and made is null then
    insert into public.projects (organization_id, client_id, name, category, start_date)
      values (item.organization_id, account.id, left(coalesce(nullif(btrim(item.details ->> 'project_name'), ''), account.name || coalesce(' · ' || label, '')), 160), item.service, day)
      returning id into made;
    insert into public.project_deliverables (organization_id, project_id, title, position)
      select item.organization_id, made, title, place - 1 from unnest(array['Reunião de briefing', 'Reunião de arquitetura de informação',
        'Primeiro protótipo', 'Desenvolvimento', 'Ajustes finos', 'Entrega']) with ordinality as stage(title, place);
  end if;
  update public.contracts set client_id = account.id, project_id = made,
    history = history || jsonb_build_object('kind', 'onboard', 'at', now()) where id = target;
end $$;
revoke all on function app.onboard_contract(uuid) from public, anon, authenticated;

-- A assinatura vale mesmo que o cadastro automático falhe: nesse caso os sócios são avisados e concluem pelo contrato.
create or replace function app.after_signature(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare item public.contracts; note text := 'Contrato assinado';
begin
  begin
    perform app.onboard_contract(target);
  exception when others then note := 'Contrato assinado: conclua o cadastro do cliente';
  end;
  select * into item from public.contracts where id = target;
  perform app.notify_roles(item.organization_id, array['owner']::public.org_role[], note, item.client_name || ' · ' || item.title, '/contratos/' || item.id);
end $$;
revoke all on function app.after_signature(uuid) from public, anon, authenticated;

create or replace function public.manage_contract(contract_id uuid, command text, expected_at timestamptz, signed_on date default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  item public.contracts;
  share_token uuid;
  day_sp date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  select * into item from public.contracts c where c.id = $1 and app.can_edit(c.organization_id, 'financeiro') for update;
  if not found then raise exception 'Contrato indisponível.'; end if;
  if item.updated_at is distinct from expected_at then raise exception 'O contrato mudou. Atualize a página e confira a versão.'; end if;
  if command = 'onboard' then
    if item.contract_status not in ('assinado', 'encerrado') then raise exception 'O contrato ainda não foi assinado.'; end if;
    perform app.onboard_contract(item.id);
    return null;
  end if;
  if command = 'send' and item.contract_status in ('pendente','enviado') then
    if btrim(item.body) = '' and item.attachment_name is null then raise exception 'Inclua o texto ou o arquivo do contrato.'; end if;
    if item.expires_at < day_sp then raise exception 'A vigência já terminou.'; end if;
    if item.link_until > now() then
      select token into share_token from app.contract_links l where l.contract_id = item.id;
      if found then return share_token; end if;
    end if;
    delete from app.contract_links l where l.contract_id = item.id;
    insert into app.contract_links(contract_id) values (item.id) returning token into share_token;
    item.contract_status := 'enviado';
    item.link_until := least(now() + interval '14 days', (item.expires_at + 1)::timestamp at time zone 'America/Sao_Paulo');
    -- Cópia das assinaturas autorizadas: trocar a assinatura no perfil depois não altera este documento.
    select coalesce(jsonb_agg(jsonb_build_object('name', p.legal_name, 'tax_id', p.tax_id, 'signature', p.signature, 'at', now()) order by m.created_at, p.legal_name), '[]'::jsonb)
      into item.partners from public.partner_signatures p
      join public.organization_members m on m.organization_id = p.organization_id and m.user_id = p.user_id and m.role = 'owner' and m.status = 'active'
      where p.organization_id = item.organization_id and p.signature is not null;
  elsif command = 'revoke' and item.contract_status = 'enviado' then
    delete from app.contract_links l where l.contract_id = item.id;
    item.contract_status := 'pendente';
    item.link_until := null;
    item.partners := '[]'::jsonb;
  elsif command = 'register' and item.contract_status = 'pendente' then
    if item.attachment_name is null or signed_on is null or signed_on > day_sp or signed_on > item.expires_at
      then raise exception 'Anexe o original assinado e informe uma data válida.'; end if;
    item.contract_status := 'assinado';
    item.signed_at := (signed_on + time '12:00') at time zone 'America/Sao_Paulo';
  elsif command = 'close' and item.contract_status = 'assinado' then
    item.contract_status := 'encerrado';
  else raise exception 'Ação indisponível para esta versão do contrato.';
  end if;
  update public.contracts set contract_status = item.contract_status, signed_at = item.signed_at, link_until = item.link_until, partners = item.partners,
    history = item.history || jsonb_build_object('kind', command, 'at', now()) where id = item.id;
  if command = 'register' then perform app.after_signature(item.id); end if;
  return share_token;
end $$;

create or replace function public.get_public_contract(share_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare item public.contracts;
begin
  select c.* into item from public.contracts c join app.contract_links l on l.contract_id = c.id
    where l.token = share_token and c.contract_status = 'enviado' and c.link_until > now() for update of c;
  if not found then return null; end if;
  if item.history -> -1 ->> 'kind' = 'send' then
    update public.contracts set history = item.history || jsonb_build_object('kind', 'view', 'at', now()) where id = item.id;
  end if;
  return jsonb_build_object('id', item.id, 'title', item.title, 'company_name', item.company_name, 'client_name', item.client_name,
    'contract_value', item.contract_value, 'payment_method', item.payment_method, 'body', item.body, 'expires_at', item.expires_at,
    'attachment_name', item.attachment_name, 'attachment_data', item.attachment_data, 'kind', item.kind, 'service', item.service, 'partners', item.partners,
    'details', jsonb_strip_nulls(jsonb_build_object('entry', item.details -> 'entry', 'days', item.details -> 'days', 'months', item.details -> 'months')));
end $$;

create or replace function public.sign_contract(share_token uuid, full_name text, email text, accepted boolean, drawing text default null)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  if accepted is not true or full_name is null or length(btrim(full_name)) not between 3 and 160 or email is null
    or length(email) > 254 or btrim(email) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or (drawing is not null and (length(drawing) > 180000 or drawing !~ '^data:image/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$'))
    then raise exception 'Confira o nome, o e-mail e o aceite.'; end if;
  select c.id into target from public.contracts c join app.contract_links l on l.contract_id = c.id
    where l.token = share_token and c.contract_status = 'enviado' and c.link_until > now() for update of c;
  if not found then raise exception 'Link indisponível ou já utilizado.'; end if;
  delete from app.contract_links where contract_id = target and token = share_token;
  if not found then raise exception 'Link indisponível ou já utilizado.'; end if;
  update public.contracts set contract_status = 'assinado', link_until = null, signed_at = now(), signer_name = btrim(full_name),
    signer_email = btrim(email), signature = drawing, history = history || jsonb_build_object('kind', 'sign', 'at', now())
    where id = target;
  perform app.after_signature(target);
  return now();
end $$;
revoke all on function public.save_partner_signature(uuid,text,text,text,boolean) from public, anon, authenticated;
grant execute on function public.save_partner_signature(uuid,text,text,text,boolean) to authenticated;
notify pgrst, 'reload schema';
