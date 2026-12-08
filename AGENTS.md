# B0W Studio Gestão

## Produto e identidade

- Use português do Brasil. Adote os termos do workspace, como demanda, prazo, entregável, conta a receber e pró-labore.
- Use Clash Display nos títulos e indicadores de destaque e Satoshi nos controles e textos. Carregue os arquivos locais da pasta `fonts` com `font-display: swap` e dê preferência a WOFF2 quando houver uma versão institucional.
- Centralize cores, fontes, escala de 4 e 8 px e estados em `src/styles/index.css`. Use superfícies escuras, bordas discretas, cantos arredondados e `#ff422a` como cor principal. Associe texto ou ícone à cor em todos os status.
- Reuse os componentes de `src/components/` em páginas, tabelas, filtros, formulários, diálogos e estados vazios. Use títulos com `text-wrap: balance` e parágrafos com `text-wrap: pretty` quando favorecer a leitura.
- Use elementos semânticos, labels persistentes, links e botões acessíveis por teclado, foco visível e alvos adequados para toque. Preserve `prefers-reduced-motion`. Revise tabelas, navegação e diálogos em 360, 390, 768, 1024, 1366, 1440 e 1920 px.

## Arquitetura

- React + Vite + TypeScript + Tailwind, estático e compatível com o GitHub Pages (HashRouter, caminhos relativos). Não use servidor Node, Express ou Firebase. A versão anterior fica em `legacy/`.
- Centralize as regras de negócio em `src/utils/domain.ts`, as permissões em `src/utils/permissions.ts`, a escolha do banco em `src/lib/supabase.ts` e as rotas em `src/App.tsx` e `src/layouts/navigation.ts`.
- Sem variáveis do Supabase, os dados ficam no SQLite local (`src/lib/local/`, sql.js + IndexedDB) com login inicial admin / admin. Com elas, use Supabase Auth, Postgres e RLS de `supabase/migrations/`. Toda tabela nova precisa existir nos dois.
- Use IDs estáveis nos vínculos. Derive agenda, gráficos e indicadores dos registros de origem. Vincule demandas a projetos quando fizer sentido e mantenha entregáveis e atividades operacionais identificáveis.
- Use status operacional em demandas e calcule o atraso a partir de prazo, horário e status. Uma mudança rápida precisa persistir o histórico, atualizar a tela e reverter a interface se a gravação falhar.
- Preserve contratos, anexos e a importação da versão anterior.

## Dados e autorização

- Preserve registros, vínculos, IDs e anexos em refatorações. Faça cópia do código antes de mudanças amplas. Faça migrações explícitas, preservando a origem e conferindo duplicatas.
- Restrinja finanças, contratos, valores comerciais e dados fiscais às permissões do papel. No modo equipe, a autorização efetiva é a RLS do Postgres.
- No frontend, use somente a URL e a chave publicável do Supabase. Nunca coloque service_role, secret key, senhas ou tokens no código ou no repositório. Evite registrar credenciais nos logs.
- Mantenha as contas pendentes fora do caixa real até a confirmação. Contabilize pró-labore pago nos lançamentos de despesa uma vez. Registre a data efetiva de confirmação quando disponível.
- Exija confirmação para excluir um registro. Desfaça seus vínculos sem excluir outros registros independentes e preserve o acesso a registros arquivados em versões anteriores. Valide as mudanças com dados fictícios e preserve a operação publicada até haver autorização de implantação.

## Validação

- Rode `npm test`, `npm run lint` e `npm run build`. Use `npm run test:db` para alterações na RLS e `tests/e2e/local-mode.mjs` (Playwright) para os fluxos no navegador.
- Confira aparência, persistência, sincronização, erros de console e navegação por teclado. Guarde capturas de teste em `artifacts/`.
