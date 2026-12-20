-- Posição livre dos blocos na mesa: distância, em px, entre o centro do tópico e o centro do tópico pai.
-- Sem valor, o tópico segue a organização automática. Mover um tópico leva o ramo inteiro com uma só gravação.
alter table public.mind_nodes
  add column if not exists offset_x integer check (offset_x between -100000 and 100000),
  add column if not exists offset_y integer check (offset_y between -100000 and 100000);
alter table public.mind_nodes drop constraint if exists mind_node_offset;
alter table public.mind_nodes add constraint mind_node_offset check ((offset_x is null) = (offset_y is null));
grant insert (offset_x, offset_y), update (offset_x, offset_y) on public.mind_nodes to authenticated;
notify pgrst, 'reload schema';
