-- Documentos independentes do cadastro fiscal e da mensalidade em client_contracts.
-- O arquivo original participa da mesma transação e da mesma RLS do documento.
create table public.contracts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations on delete cascade,
  client_id uuid references public.clients on delete set null,
  title text not null check (length(btrim(title)) between 1 and 180),
  company_name text not null check (length(btrim(company_name)) between 1 and 200),
  client_name text not null check (length(btrim(client_name)) between 1 and 200),
  contract_value numeric(14,2) not null check (contract_value >= 0 and contract_value < 1000000000000),
  payment_method text not null default '' check (length(payment_method) <= 500),
  body text not null default '' check (length(body) <= 100000),
  attachment_name text,
  attachment_data text,
  expires_at date,
  contract_status text not null default 'pendente' check (contract_status in ('pendente','enviado','assinado','encerrado')),
  link_until timestamptz,
  signed_at timestamptz,
  signer_name text,
  signer_email text,
  signature text,
  history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((attachment_name is null) = (attachment_data is null)),
  check (attachment_name is null or (length(attachment_name) <= 255 and attachment_name ~* '\.(pdf|docx)$'
    and length(attachment_data) <= 6990508 and attachment_data ~ '^(JVBERi0|UEsDB)[A-Za-z0-9+/=]+$'))
);
create index contracts_org on public.contracts(organization_id, created_at desc);
-- O token não circula nas listagens, no Realtime ou no backup JSON.
create table app.contract_links (
  contract_id uuid primary key references public.contracts on delete cascade,
  token uuid not null unique default gen_random_uuid()
);
revoke all on app.contract_links from public, anon, authenticated;

create function app.check_contract_client() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.client_id is not null and not exists (select from public.clients where id = new.client_id and organization_id = new.organization_id)
    then raise exception 'Cliente indisponível.'; end if;
  return new;
end $$;
create trigger check_contract_client before insert or update of client_id on public.contracts for each row execute function app.check_contract_client();
create trigger touch_updated_at before update on public.contracts for each row execute function app.touch_updated_at();
alter table public.contracts enable row level security;
revoke all on public.contracts from public, anon, authenticated;
grant select, delete,
  insert (organization_id, client_id, title, company_name, client_name, contract_value, payment_method, body, expires_at, attachment_name, attachment_data),
  update (client_id, title, company_name, client_name, contract_value, payment_method, body, expires_at, attachment_name, attachment_data)
  on public.contracts to authenticated;
create policy contracts_read on public.contracts for select to authenticated using (app.can_view(organization_id, 'financeiro'));
create policy contracts_create on public.contracts for insert to authenticated with check (app.can_edit(organization_id, 'financeiro'));
create policy contracts_edit on public.contracts for update to authenticated
  using (app.can_edit(organization_id, 'financeiro') and contract_status = 'pendente')
  with check (app.can_edit(organization_id, 'financeiro') and contract_status = 'pendente');
create policy contracts_delete on public.contracts for delete to authenticated using (app.can_edit(organization_id, 'financeiro'));

-- Trava a versão revisada pelo editor. Reabrir um rascunho invalida a URL anterior.
create function public.manage_contract(contract_id uuid, command text, expected_at timestamptz, signed_on date default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  item public.contracts;
  share_token uuid;
  day_sp date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  select * into item from public.contracts c where c.id = $1 and app.can_edit(c.organization_id, 'financeiro') for update;
  if not found then raise exception 'Contrato indisponível.'; end if;
  if item.updated_at is distinct from expected_at then raise exception 'O contrato mudou. Atualize a página e confira a versão.'; end if;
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
  elsif command = 'revoke' and item.contract_status = 'enviado' then
    delete from app.contract_links l where l.contract_id = item.id;
    item.contract_status := 'pendente';
    item.link_until := null;
  elsif command = 'register' and item.contract_status = 'pendente' then
    if item.attachment_name is null or signed_on is null or signed_on > day_sp or signed_on > item.expires_at
      then raise exception 'Anexe o original assinado e informe uma data válida.'; end if;
    item.contract_status := 'assinado';
    item.signed_at := (signed_on + time '12:00') at time zone 'America/Sao_Paulo';
  elsif command = 'close' and item.contract_status = 'assinado' then
    item.contract_status := 'encerrado';
  else raise exception 'Ação indisponível para esta versão do contrato.';
  end if;
  update public.contracts set contract_status = item.contract_status, signed_at = item.signed_at, link_until = item.link_until,
    history = item.history || jsonb_build_object('kind', command, 'at', now()) where id = item.id;
  return share_token;
end $$;

-- O link dá acesso apenas à versão enviada, até o primeiro aceite ou o fim do prazo.
create function public.get_public_contract(share_token uuid)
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
    'attachment_name', item.attachment_name, 'attachment_data', item.attachment_data);
end $$;

create function public.sign_contract(share_token uuid, full_name text, email text, accepted boolean, drawing text default null)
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
  return now();
end $$;
revoke all on function public.manage_contract(uuid,text,timestamptz,date), public.get_public_contract(uuid),
  public.sign_contract(uuid,text,text,boolean,text) from public, anon, authenticated;
grant execute on function public.manage_contract(uuid,text,timestamptz,date) to authenticated;
grant execute on function public.get_public_contract(uuid), public.sign_contract(uuid,text,text,boolean,text) to anon, authenticated;
do $$ begin
  if exists (select from pg_publication where pubname = 'supabase_realtime' and not puballtables) then
    alter publication supabase_realtime add table public.contracts;
  end if;
end $$;
notify pgrst, 'reload schema';
