-- Um mapa pertence a um projeto opcional. Cada tópico tem identidade própria.
create table public.mind_maps (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations on delete cascade,
  project_id uuid references public.projects on delete set null,
  title text not null check (length(btrim(title)) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id)
);
create table public.mind_nodes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  map_id uuid not null,
  parent_id uuid,
  title text not null check (length(btrim(title)) between 1 and 120),
  note text not null default '' check (length(note) <= 10000),
  color text not null default 'neutral' check (color in ('neutral','blue','purple','orange','pink','green')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (map_id, id),
  foreign key (organization_id, map_id) references public.mind_maps (organization_id, id) on delete cascade,
  foreign key (map_id, parent_id) references public.mind_nodes (map_id, id) on delete cascade,
  check (id <> parent_id)
);
create unique index mind_node_root on public.mind_nodes(map_id) where parent_id is null;
create index mind_node_parent on public.mind_nodes(map_id, parent_id);
alter table public.tasks add column mind_node_id uuid references public.mind_nodes on delete set null;
create unique index one_task_per_node on public.tasks(mind_node_id) where mind_node_id is not null;

create function app.check_map_reference() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'tasks' then
    if new.mind_node_id is not null and not exists (select from public.mind_nodes where id = new.mind_node_id and organization_id = new.organization_id)
      then raise exception 'Tópico indisponível.'; end if;
  elsif new.project_id is not null and not exists (select from public.projects where id = new.project_id and organization_id = new.organization_id)
    then raise exception 'Projeto indisponível.'; end if;
  return new;
end $$;
create trigger check_map_task before insert or update of mind_node_id, organization_id on public.tasks
  for each row execute function app.check_map_reference();
create trigger check_map_project before insert or update of project_id on public.mind_maps
  for each row execute function app.check_map_reference();

-- Raiz e mapa nascem na mesma transação. Só a exclusão do mapa remove sua raiz.
create function app.create_map_root() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.mind_nodes (id, organization_id, map_id, title) values (new.id, new.organization_id, new.id, new.title);
  return new;
end $$;
create trigger map_root after insert on public.mind_maps for each row execute function app.create_map_root();
create function app.touch_map() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.parent_id, old.parent_id) is not null or tg_op = 'UPDATE' then
    update public.mind_maps set updated_at = now() where id = coalesce(new.map_id, old.map_id);
  end if;
  return null;
end $$;
create trigger touch_map after insert or update or delete on public.mind_nodes for each row execute function app.touch_map();
create trigger touch_updated_at before update on public.mind_maps for each row execute function app.touch_updated_at();
create trigger touch_updated_at before update on public.mind_nodes for each row execute function app.touch_updated_at();

alter table public.mind_maps enable row level security;
alter table public.mind_nodes enable row level security;
revoke all on public.mind_maps, public.mind_nodes from public, anon, authenticated;
grant select, delete, insert (organization_id, title, project_id), update (title, project_id) on public.mind_maps to authenticated;
grant select, delete, insert (organization_id, map_id, parent_id, title, note, color), update (title, note, color) on public.mind_nodes to authenticated;
create policy maps_read on public.mind_maps for select to authenticated using (app.can_view(organization_id, 'demandas'));
create policy maps_write on public.mind_maps for all to authenticated using (app.can_edit(organization_id, 'demandas')) with check (app.can_edit(organization_id, 'demandas'));
create policy nodes_read on public.mind_nodes for select to authenticated using (app.can_view(organization_id, 'demandas'));
create policy nodes_create on public.mind_nodes for insert to authenticated with check (app.can_edit(organization_id, 'demandas') and parent_id is not null);
create policy nodes_edit on public.mind_nodes for update to authenticated using (app.can_edit(organization_id, 'demandas')) with check (app.can_edit(organization_id, 'demandas'));
create policy nodes_delete on public.mind_nodes for delete to authenticated using (app.can_edit(organization_id, 'demandas') and parent_id is not null);

do $$ begin
  if exists (select from pg_publication where pubname = 'supabase_realtime' and not puballtables) then
    alter publication supabase_realtime add table public.mind_maps, public.mind_nodes;
  end if;
end $$;
notify pgrst, 'reload schema';
