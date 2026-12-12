-- Privilégios de tabela para usuários logados.
-- Projetos novos do Supabase não concedem mais acesso automático às tabelas do schema public.
-- O RLS (migrações anteriores) continua decidindo quais linhas cada pessoa lê e grava.
-- Visitantes sem login (anon) não recebem acesso a tabelas: usam só as funções públicas já liberadas.

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
