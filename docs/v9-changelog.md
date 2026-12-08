# v9: mudanças por fase

## Fase 1: higiene e auditoria

- Pasta limpa: `artifacts/firebase-cli/` (383 MB), logs de debug, `dist/` e `__pycache__` removidos e ignorados.
- `.env.local` conferido: nunca versionado e não acessível pelo GitHub Pages.
- README único e guias em `docs/` (implantação, Google Sign-In, agentes, LGPD).
- [Auditoria v9](./auditoria-v9.md), com capturas, axe e Lighthouse em `artifacts/v9/fase-1/`.

## Fase 2: design system

**Tokens (`app/theme.css`)**
- Paleta por tema: `:root` (escuro) e `[data-theme="light"]`, válida em qualquer contêiner. Os nomes antigos (`--panel`, `--surface`, `--hover`, `--control-line`…) continuam como apelidos.
- Superfícies: fundo e três níveis de elevação (`--surface-1` cartões, `--surface-2` controles, `--surface-3` diálogos, menus e toasts).
- Tons de status e de eventos do calendário por tema, sempre com ícone e texto.
- Escala tipográfica (`--text-display` a `--text-micro`) com tracking por tamanho: `-.03em` só no display (≥ 40 px), quase zero em títulos de cartão. Números tabulares em tabelas, datas, KPIs e totais.
- Raios, sombras (`--shadow-1/2/3`), espaçamento 4/8 e motion (`--duration-fast/base/slow`, `--ease-out`).
- Documentos A4 com tokens `--doc-*` (o papel continua branco em qualquer tema).

**Limpeza**
- Nenhum `style=""` em `index.html` nem nos módulos JS (eram 41). Cores soltas de `documents.css`, `dashboard.js` e do banner do PWA viraram tokens. `login.css` mantém a paleta própria do login, como define o `AGENTS.md`.

**Tema e densidade**
- Claro, escuro ou sistema no workspace inteiro, salvo por usuário em **Configurações → Aparência**, incluindo o fundo animado, `theme-color` e `color-scheme`. O padrão continua escuro.
- Densidade confortável ou compacta para tabelas, listas e navegação.
- Clash Display é a fonte padrão dos títulos. Satoshi continua opcional.

**Componentes (`app/components.js`)**
- Novos: `tone`, `chip`, `switchField`, `segmented`, `menu` (teclado: Enter, setas, Esc), tooltip via `data-tooltip`, `banner`, `kpi` (variação e minigráfico), `sparkline`, `card` e `busy` (botão com carregamento).
- `toast(mensagem, { undo })` com botão **Desfazer**.
- Tabelas com rolagem horizontal ficam focáveis pelo teclado.
- Animações curtas (150 a 250 ms), entrada em sequência na primeira carga, diálogos e drawer animados. Tudo desligado com `prefers-reduced-motion`.

**Styleguide**
- `?styleguide=1` (só Administrador ou workspace local) mostra tokens e componentes nos temas claro e escuro, lado a lado, com toast, diálogo e drawer funcionando.

**Acessibilidade**
- axe sem violações nas 14 telas, nos dois temas, em 1440 e 390 px. Corrigidos: nome acessível do botão de perfil, landmark do atalho "Pular para o conteúdo", contraste do slogan do login e dos dias do calendário, ordem de títulos no calendário mobile, regiões com nome duplicado e rolagem de tabelas sem foco.

**Validação**
- `npm test` 26/26, `npm run build` ok, fluxo de briefing ponta a ponta e teste de interações (tema, densidade, Desfazer, menu por teclado, bloqueio do styleguide para Operações) sem erros de console.
- Capturas em `artifacts/v9/fase-2/`: 7 larguras × 14 telas nos dois temas (`light-*` para o claro), contra o "antes" em `artifacts/v9/fase-1/`.
