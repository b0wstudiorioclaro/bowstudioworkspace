-- Situação do contrato do cliente (assinatura e vigência), exibida na lista de clientes.
-- Só acrescenta colunas: os contratos existentes ficam como "pendente" (a enviar) e nada é apagado.
-- A leitura e a escrita continuam restritas pelas políticas contracts_select e contracts_write (área financeiro).
alter table public.client_contracts
  add column if not exists contract_status text not null default 'pendente',
  add column if not exists signed_at date,
  add column if not exists expires_at date;

do $$ begin
  alter table public.client_contracts add constraint client_contracts_status_check
    check (contract_status in ('pendente', 'enviado', 'assinado', 'encerrado'));
exception when duplicate_object then null; end $$;

notify pgrst, 'reload schema';
