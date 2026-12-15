-- Arquivos do cliente: links (Google Drive, pastas, Figma) e arquivos enviados ao workspace.
-- Só acrescenta: nenhuma tabela ou registro existente é alterado.
-- Leitura: equipe com acesso à área Clientes. Escrita: quem edita Clientes.
-- Os arquivos enviados vão para o bucket privado org-files, em <organização>/clients/<cliente>/…,
-- já protegido pelas políticas org_files_* (pasta = organização).
-- Espelho local: src/lib/local/schema.ts (tabela client_files).

create table if not exists public.client_files (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 200),
  kind text not null default 'link' check (kind in ('link', 'file')),
  url text check (url is null or url ~* '^https?://'),
  file_path text,
  mime_type text,
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint client_files_target check ((kind = 'link' and url is not null) or (kind = 'file' and file_path is not null))
);
create index if not exists client_files_client_idx on public.client_files (organization_id, client_id, created_at desc);

drop trigger if exists touch_updated_at on public.client_files;
create trigger touch_updated_at before update on public.client_files for each row execute function app.touch_updated_at();

drop trigger if exists audit_changes on public.client_files;
create trigger audit_changes after insert or update or delete on public.client_files for each row execute function app.audit();

alter table public.client_files enable row level security;
alter table public.client_files force row level security;

drop policy if exists client_files_select on public.client_files;
drop policy if exists client_files_write on public.client_files;
create policy client_files_select on public.client_files for select to authenticated using (app.can_view(organization_id, 'clientes'));
create policy client_files_write on public.client_files for all to authenticated
  using (app.can_edit(organization_id, 'clientes')) with check (app.can_edit(organization_id, 'clientes'));

grant select, insert, update, delete on public.client_files to authenticated;

-- Atualização ao vivo: as telas recarregam quando outra pessoa grava nestas tabelas.
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['clients', 'client_contracts', 'client_files', 'projects', 'events', 'transactions', 'leads', 'campaigns', 'landing_pages', 'team_members']
    loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

notify pgrst, 'reload schema';
