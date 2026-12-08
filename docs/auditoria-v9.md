# Auditoria v9

Data: 7/12/2026. Base auditada: a versão local com Briefings e agentes Claude, antes da Fase 2. Workspace local (`?local=1`) com dados fictícios, Chromium 149, `reducedMotion: reduce`. Capturas nas larguras 360, 390, 768, 1024, 1366, 1440 e 1920 em [`artifacts/v9/fase-1/`](../artifacts/v9/fase-1/), com os dados brutos em `auditoria.json`.

## Resumo

| Área | Situação | Prioridade |
| --- | --- | --- |
| Segredos | `.env.local` nunca foi versionado: o repositório público tem 10 arquivos, nenhum commit o cita e a URL no Pages responde 404 | Ok |
| Performance do login | Lighthouse mobile 53, LCP 5,3 s, TBT 1.460 ms | Alta |
| Login no celular | Aviso de cookies cobre o botão Entrar em 360 px e o formulário exige rolagem | Alta |
| Acessibilidade | 2 regras sérias e 2 moderadas no axe; Lighthouse 100 no login | Média |
| Tipografia | 11 valores soltos de `letter-spacing`, de -.045em a .1em | Média |
| Tokens e estilos | 41 `style=""` inline (index.html e documents.js); 100 cores hex fora de `theme.css` | Média |
| Tema | Modo claro só no login | Média (Fase 2) |
| Sincronização | Polling REST a cada 5 s; sem fila offline | Média (Fase 7) |
| Marca | "B0W" com zero em títulos, manifesto e metadados | Baixa (Fase 8) |

## Performance (Lighthouse 13.6, mobile)

| Tela | Performance | Acessibilidade | Boas práticas | FCP | LCP | TBT | CLS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Login | **53** | 100 | 100 | 1,5 s | **5,3 s** | **1.460 ms** | 0,001 |
| Visão geral | 100* | 100 | 100 | 1,0 s | 1,9 s | 10 ms | 0,001 |

\* A Visão geral foi medida com o service worker já instalado (para preservar os dados fictícios no IndexedDB), então os arquivos vieram do cache. O número real de primeira visita fica entre os dois. A Fase 7 mede sem cache.

Causas no login:
- `vendor/three-0.128.0.min.js` (603 KB) e o SVGLoader (65 KB) são analisados enquanto a página carrega. O Lighthouse estima 549 KB de JavaScript sem uso nesse momento. Esse é o principal motivo do TBT.
- Os 20 scripts do workspace (`<script defer>`) carregam na tela de login, mesmo sem uso antes da autenticação.
- CSS sem uso: 43 KB (o `theme.css` inteiro do workspace chega no login).
- `html2pdf` (906 KB) já é carregado sob demanda. Manter.

Relatórios completos: `artifacts/v9/fase-1/lighthouse-login.html` e `lighthouse-visao-geral.html`.

## Acessibilidade (axe 4.14, 1440 e 390 px, 13 telas + login)

| Regra | Impacto | Onde | Causa |
| --- | --- | --- | --- |
| `label-content-name-mismatch` | Sério | Todas as telas do workspace | O botão de perfil mostra "Workspace" (ou o primeiro nome), mas o `aria-label` é "Perfil de …". O nome acessível precisa começar pelo texto visível |
| `color-contrast` | Sério | Login (tema claro) e Calendário/Social em 390 px | `.login-slogan` sobre o fundo claro do grainient; legendas pequenas do calendário no celular |
| `region` | Moderado | Todas as telas do workspace | `.skip-link` fora de qualquer landmark |
| `heading-order` | Moderado | Calendário e Social em 390 px | `h3` sem `h2` antes na visão compacta |

Sem violações críticas. O Lighthouse marcou 100 em acessibilidade no login. Na Visão geral, só a regra do botão de perfil.

## Inconsistências visuais

- **Login, cookies sobre o formulário** ([login-360](../artifacts/v9/fase-1/login-360.png), [login-1440](../artifacts/v9/fase-1/login-1440.png)): o banner fica fixo no rodapé e cobre o botão Entrar no celular e o slogan no desktop. O formulário também só aparece depois de rolar em 360 × 640.
- **Login, ordem do card**: links jurídicos, "Preferências de cookies", "Criar conta" e "Abrir workspace local" ficam dentro do card, com o mesmo peso visual do formulário.
- **Títulos com Clash Display**: `-.045em`, `-.04em` e `-.035em` em títulos médios e métricas deixam as palavras coladas ("Demandas por status", "Projetos em andamento"). Não há escala de tamanhos: cada componente define o seu.
- **Números**: só `.metric`, `time` e `.numeric` usam `tabular-nums`. Tabelas e totais financeiros não.
- **Documentos A4**: o editor da nota de cobrança em `index.html` e os modelos em `documents.js` usam `style=""` inline, cores próprias (`#161614`, `#787873`) e classes legadas (`.btn`, `.btn-light`, `.modal`), fora do sistema de componentes.
- **Indicador de sincronização**: aparece como "Local" isolado na topbar, sem os estados Salvando, Offline e Conflito.
- **Visão geral**: o saldo em caixa abre o painel e o gráfico financeiro ocupa a dobra. Não há resposta para "o que precisa de atenção hoje".
- **Tema**: o workspace é só escuro. O login tem claro e escuro com paleta própria em `login.css`.

## Dívidas técnicas

1. **Carregamento**: 20 scripts globais com `defer`, ordem de dependência manual (`BowApp`, `BowDomain` como globais) e nenhuma divisão por rota.
2. **Sincronização**: `store.js` faz polling REST a cada 5 s (pausado com diálogo aberto ou campo em foco). Gravações com ETag e rebase são sólidas e devem ser mantidas.
3. **Offline**: o service worker guarda a interface, mas não há fila de gravações. Uma gravação sem rede falha e reverte a tela.
4. **Service worker**: a versão do cache (`CACHE_NAME`) é aumentada à mão e não há aviso de nova versão.
5. **Tokens**: 74 cores hex dentro de `theme.css`, 25 em `login.css`, 40 em `documents.css`, 13 em `documents.js` e 8 em `dashboard.js`. Sem tokens de sombra, duração ou easing.
6. **Componentes ausentes**: switch, segmented control, menu suspenso, tooltip, toast com Desfazer e banner de erro/offline.
7. **Testes de navegador**: `tests/browser.py` depende de Python, que não está instalado nesta máquina. O teste novo `tests/briefing-flow.cjs` usa Playwright para Node.
8. **Emulador**: o `firebase-tools` atual exige Java 21. A máquina tem Java 8 no PATH. Nesta auditoria usei um Java 21 portátil para rodar `tests/firebase-rules.cjs`, que passou.
9. **Marca**: "B0W" (com zero) em `<title>`, `alt`, `manifest.json`, mensagens e documentos. "BØW" aparece em parte dos textos jurídicos.

## Limpeza feita na Fase 1

- Removidos da pasta: `artifacts/firebase-cli/` (383 MB), `firebase-debug.log`, `database-debug.log`, `dist/` e `tests/__pycache__/`. Todos continuam no `.gitignore`, que agora também ignora `ui-debug.log`, `.DS_Store` e `Thumbs.db`.
- `LEIA-ME.md` e `README-ATUALIZACAO.md` foram incorporados ao `README.md` e a `docs/implantacao.md`, `docs/google-sign-in.md` e `docs/agentes.md`.
