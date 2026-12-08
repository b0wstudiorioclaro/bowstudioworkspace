# B0W Studio Gestão

## Produto e identidade

- Use português do Brasil. Adote os termos do workspace, como demanda, prazo, entregável, conta a receber e pró-labore.
- Use Clash Display nos títulos e indicadores de destaque e Satoshi nos controles e textos. Carregue os arquivos locais da pasta `fonts` com `font-display: swap` e dê preferência a WOFF2 quando houver uma versão institucional.
- Centralize cores, fontes, escala de 4 e 8 px e estados em `app/theme.css`. Use superfícies escuras, bordas discretas e `#ff422a` como cor principal do workspace e da tela de acesso. Mantenha a paleta dos modos claro e escuro do login em `app/login.css`. Associe texto ou ícone à cor em todos os status.
- Reuse os componentes de `app/components.js` em páginas, tabelas, filtros, formulários, diálogos e estados vazios. Use títulos com `text-wrap: balance` e parágrafos com `text-wrap: pretty` quando favorecer a leitura.
- Use elementos semânticos, labels persistentes, links e botões acessíveis por teclado, foco visível e alvos adequados para toque. Preserve `prefers-reduced-motion`. Revise tabelas, navegação e diálogos em 360, 390, 768, 1024, 1366, 1440 e 1920 px.

## Arquitetura

- Mantenha o frontend estático compatível com o GitHub Pages. Use caminhos relativos, incluindo no manifesto e no service worker.
- Centralize o modelo e as regras de negócio em `app/domain.js`, a autorização e a persistência em `app/store.js` e a navegação em `app/workspace.js`. Registre páginas e ações no módulo responsável.
- Use IDs estáveis nos vínculos. Derive agenda, gráficos e indicadores dos registros de origem. Vincule demandas a projetos quando fizer sentido e mantenha entregáveis e atividades operacionais identificáveis.
- Use status operacional em demandas e calcule o atraso a partir de prazo, horário e status. Uma mudança rápida precisa persistir o histórico, atualizar a tela e reverter a interface se a gravação falhar.
- Carregue o gerador de PDF sob demanda. Preserve a importação de cronogramas, a exportação A4 e os contratos e anexos existentes.

## Dados e autorização

- Preserve registros, vínculos, IDs e anexos em refatorações. Faça cópia do código antes de mudanças amplas. Faça migrações explícitas, preservando a origem e conferindo duplicatas.
- Restrinja finanças, contratos, valores comerciais e dados fiscais no Realtime Database. Use Firebase Authentication e `database.rules.json` para a autorização efetiva.
- Use `firebase-config.json` somente para configuração Web pública. Guarde senhas, tokens privados e chaves administrativas fora do código. Evite registrar credenciais nos logs.
- Mantenha as contas pendentes fora do caixa real até a confirmação. Contabilize pró-labore pago nos lançamentos de despesa uma vez. Registre a data efetiva de confirmação quando disponível.
- Exija confirmação para excluir um registro. Desfaça seus vínculos sem excluir outros registros independentes e preserve o acesso a registros arquivados em versões anteriores. Valide as mudanças com dados fictícios e preserve a operação publicada até haver autorização de implantação.

## Validação

- Rode `npm test` e `npm run build`. Use Playwright para validar os fluxos no navegador e o emulador do Firebase para alterações nas regras.
- Confira aparência, persistência, sincronização, erros de console e navegação por teclado. Guarde capturas de teste em `artifacts/`.
