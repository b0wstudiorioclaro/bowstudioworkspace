# Banco compartilhado e contas da equipe (Supabase)

Sem configuração, o app roda no **modo local**: os dados ficam só no navegador de quem usa, e cada computador tem o próprio banco. Para que cada sócio e cada funcionário entre com a própria conta e todos vejam os mesmos dados, ligue o **modo equipe** com o Supabase (o plano gratuito atende).

## 1. Criar o projeto

1. Entre em [supabase.com](https://supabase.com), clique em **New project** e escolha a região **South America (São Paulo)**.
2. Guarde a senha do banco num gerenciador de senhas. Ela **não** vai para o código.

## 2. Criar as tabelas e as permissões

No painel do projeto, abra **SQL Editor** e rode, **nesta ordem**, o conteúdo de cada arquivo de `supabase/migrations/`:

1. `20261208000100_schema.sql`
2. `20261208000200_security.sql`
3. `20261208000300_functions.sql`
4. `20261211000100_access_by_area.sql`
5. `20261212000100_grants.sql` (dá às pessoas logadas acesso às tabelas, que o RLS filtra; projetos novos do Supabase não liberam isso sozinhos)
6. `20261212000200_contract_status.sql`
7. `20261214000100_client_files.sql`
8. `20261219000100_mind_maps.sql`
9. `20261219000200_contracts.sql`
10. `20261220000100_mind_positions.sql` (posição livre dos blocos do mapa mental)
11. `20261221000100_contract_services.sql` (contratos por serviço, assinatura dos sócios e cadastro automático ao assinar)

Em uma instalação existente, confira o histórico e aplique apenas as migrações pendentes em ordem antes de liberar a interface. O envio do código ao GitHub não executa as migrações do Postgres. A versão local atualiza o SQLite na abertura.

Os documentos da aba Contratos ficam em `contracts`, separados de `client_contracts` e do armazenamento compartilhado de arquivos de clientes. A migração mantém os registros de cobrança intactos. Os links ficam fora das tabelas públicas e do backup JSON. As funções de consulta e aceite recebem o token do link. Somente quem edita o Financeiro pode gerar ou revogar um link.

Os mapas usam `mind_maps` e `mind_nodes`. A coluna opcional `tasks.mind_node_id` identifica o tópico de origem das demandas criadas pelo editor. A migração mantém as demandas existentes sem vínculo com tópicos.

Pelo terminal, a alternativa é a CLI: `npx supabase login`, `npx supabase link --project-ref <id-do-projeto>` e `npx supabase db push`.

## 3. Login por e-mail

Em **Authentication → Sign In / Providers**, deixe **Email** ativo. Em **Authentication → URL Configuration**:

- **Site URL**: o endereço publicado do app (por exemplo, o do GitHub Pages).
- **Redirect URLs**: o mesmo endereço e `http://localhost:5173` para testes.

## 4. Ligar o app ao projeto

Em **Project Settings → API Keys**, copie a **URL do projeto** e a **chave publicável** (`sb_publishable_...`).

- **No computador**: copie `.env.example` para `.env.local` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`.
- **Na publicação**: as mesmas duas variáveis precisam existir no momento do `npm run build`. Se a publicação usa GitHub Actions, cadastre-as em **Settings → Secrets and variables → Actions → Variables**.

Use somente a URL e a chave publicável. Nunca coloque a `service_role`, a secret key ou a senha do banco no código, no `.env` versionado ou no GitHub.

## 5. Primeiro acesso: o primeiro sócio

1. Abra o app e clique em **Criar conta**. A primeira pessoa a se cadastrar cria a organização e vira **sócio**.
2. Depois disso, o cadastro aberto fecha: só entra quem tiver convite.

## 6. Convidar os outros sócios e a equipe

Em **Configurações → Equipe e acessos**:

- **Sócio**: vê e edita tudo, inclusive o financeiro, e gerencia os acessos. Pode haver vários.
- **Funcionário**: os sócios marcam, área por área, **Sem acesso**, **Ver** ou **Ver e editar**. O padrão de um funcionário novo é ver toda a operação e editar demandas, calendário e social media, sem CRM e sem financeiro.
- **Cliente**: vê só o próprio cliente, projetos e demandas, e aprova materiais.

O convite gera um link (válido por 14 dias). Envie para a pessoa, que cria a conta com o mesmo e-mail do convite. Para mudar o que alguém vê, use o botão **Acessos** ao lado do nome.

| Área | O que libera |
| --- | --- |
| Quadro e demandas | Quadro geral, demandas, projetos, entregáveis e aprovações |
| Clientes | Tela e cadastro de clientes (os nomes aparecem para a equipe nas demandas) |
| Briefings | Links de briefing e respostas |
| Calendário | Agenda do estúdio |
| Social Media | Pauta editorial |
| Tráfego Pago | Campanhas e resultados (custos de mídia ficam no Financeiro) |
| Landing Pages | Páginas publicadas e em produção |
| CRM Comercial | Leads, propostas e valores comerciais |
| Financeiro e relatórios | Caixa, contas, contratos, custos de mídia e relatórios |
| Equipe | Cadastro das pessoas da equipe |

Mesmo sem a área de demandas, cada pessoa sempre vê as demandas atribuídas a ela e pode mudar o status e o checklist delas.

A regra vale no próprio banco (Row Level Security), não só na tela: quem não tem acesso não consegue ler nem gravar aqueles dados, nem chamando a API direto.

## 7. Trazer os dados do modo local

No navegador que tinha os dados locais, abra **Configurações → Backup e migração** e baixe o backup. Já no modo equipe, entre como sócio e use **Importar backup anterior** na mesma seção. A importação atualiza o que já existe sem duplicar e não apaga nada.

## Validação

`npm run test:db` roda as migrações num PostgreSQL em memória e confere as regras: isolamento entre organizações, vários sócios, acesso por área (ver × editar), funcionário que não altera o próprio acesso e demandas atribuídas.
