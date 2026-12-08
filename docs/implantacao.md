# Implantação

Este guia cobre a publicação do workspace com Firebase Authentication, o primeiro administrador, o cadastro da equipe, os perfis, a sincronização e o PWA. Para o login com Google, veja [google-sign-in.md](./google-sign-in.md). Para os agentes de IA, veja [agentes.md](./agentes.md).

## Antes de publicar

1. Exporte uma cópia do banco (`bow_studio_v8` e `bow_studio_v7`) e baixe o backup JSON pela versão publicada em **Configurações → Backup e migração**.
2. Valide tudo primeiro em um projeto Firebase de teste, com dados fictícios.
3. Rode `npm test`, `npm run build` e os testes de regras no emulador (veja [Validação](#validação)).

## Firebase Authentication e regras

O código antigo comparava uma senha compartilhada no navegador e chamava a API do Realtime Database sem token de usuário. O workspace atual usa contas individuais, tokens do Firebase Authentication e regras no servidor. Referências: [Firebase Authentication](https://firebase.google.com/docs/auth/web/password-auth) e [regras do Realtime Database](https://firebase.google.com/docs/database/security/rules-conditions).

1. Em **Authentication → Sign-in method**, ative E-mail/Senha (e Google, se for usar).
2. Preencha `projectId`, `apiKey` e `databaseURL` em `firebase-config.json` com os dados públicos do app Web (**Configurações do projeto → Seus apps**). A `apiKey` Web é pública e começa com `AIza`. O projeto aponta para o Realtime Database de `bow-studio-eebe2`.
3. Publique `database.rules.json` no Realtime Database. Se o banco atender outros aplicativos, preserve as regras dos caminhos deles e confira que os caminhos de gestão continuam protegidos desde a raiz.
4. Com a nova versão servida e autenticada, abra **Configurações → Backup e migração** e escolha **Migrar da nuvem anterior**, **Recuperar cache anterior** (mesmo navegador e origem) ou **Importar backup**. Confira o volume exibido e confirme. A migração só preenche um destino vazio e mantém a origem para consulta.
5. Confira contratos, arquivos, responsáveis e caixa com a conta administradora. Valide a separação de acesso com uma conta de Operações.

## Conta principal e primeiro administrador

A conta `bowstudiorioclaro@gmail.com` recebe o perfil de Administrador no primeiro acesso. As regras aceitam essa gravação somente quando o token traz esse e-mail confirmado (`email_verified`). No cadastro por senha, confirme o e-mail antes de continuar.

Para criar ou recuperar outro administrador manualmente, copie o UID em **Authentication → Users** e, em **Realtime Database → Dados**, crie ou edite apenas `bow_studio_v8/members/<uid>` com `name` e `role: "admin"`.

Pelo terminal, instale as dependências com `npm --prefix functions ci` e use uma credencial administrativa mantida fora do workspace ([Admin SDK](https://firebase.google.com/docs/admin/setup)). O comando só altera o perfil do UID vinculado a um e-mail confirmado:

```sh
npm run admin:restore -- bow-studio-eebe2 admin@exemplo.com "Nome da pessoa"
```

## Cadastro da equipe

**Criar conta** registra o usuário no Firebase Authentication e envia o link de confirmação. Depois de confirmar o e-mail, a pessoa solicita acesso. Em **Configurações → Gerenciar acessos**, o administrador aprova e escolhe o perfil. O acesso aos registros começa após a aprovação.

O cadastro exige oito caracteres, confirmação de senha e aceite dos documentos vigentes. A solicitação guarda as versões aceitas e a data do servidor. **Esqueci minha senha** usa o e-mail de recuperação do Firebase e mostra a mesma confirmação para endereços cadastrados e desconhecidos.

## Perfis e sincronização

| Perfil | Acesso |
| --- | --- |
| Administrador | Operação, financeiro, acesso da equipe e migração |
| Financeiro | Operação, contas, contratos, dados fiscais e relatórios |
| Operações | Clientes operacionais, projetos, demandas, briefings, agenda, editorial, equipe, desempenho de campanhas e CRM |

O perfil Operações recebe somente `bow_studio_v8/data/operations`. Cobrança, contratos e custos ficam em `bow_studio_v8/data/finance`. O workspace verifica revisões a cada cinco segundos na aba ativa. Cada gravação usa ETag com releitura em caso de concorrência, e alterações incompatíveis na mesma informação pedem revisão. O nó `bow_studio_v7` continua legível pelo administrador para migração.

Briefings públicos ficam em `bow_studio_v8/briefingLinks/<token>` (leitura pelo token, sem listagem) e `bow_studio_v8/briefingResponses/<token>` (uma gravação pública enquanto o link está aberto e no prazo; leitura só pela equipe).

## PWA e publicação no GitHub Pages

`npm run build` valida os scripts e gera `dist/`, com interface, fontes, ícones, PWA, biblioteca de PDF e configuração Web. Testes, dados fictícios, artefatos e regras ficam fora. Publique o conteúdo de `dist/`.

- O service worker guarda só os arquivos da interface. Requisições ao Firebase e dados financeiros não passam pelo cache. A cada mudança de arquivos da interface, aumente `CACHE_NAME` em `sw.js`.
- O manifesto usa caminhos relativos, compatíveis com hospedagem em subpasta.
- Depois de publicar, recarregue o site e use **Instalar app** quando o navegador oferecer. O atalho antigo não vira instalação nova sozinho. O navegador decide se oferece instalação ou atalho.
- Não limpe os dados do navegador sem antes exportar um backup do app.

## Validação

- `npm test`: migração, progresso, agenda, status, cronograma, cálculos, concorrência, briefings e agentes.
- `npm run build`: sintaxe e referências de arquivos.
- Regras: inicie o emulador do Realtime Database (`npx firebase-tools emulators:start --only database --project demo-bowstudio`, que exige Java 21) e rode `BOW_EMULATOR_PORT=9000 node tests/firebase-rules.cjs` com `firebase` e `@firebase/rules-unit-testing` instalados.
- Navegador: com `npm start -- 4177` rodando e o Playwright instalado, `node tests/briefing-flow.cjs` percorre o briefing de ponta a ponta. `tests/browser.py` (Playwright Python) cobre o workspace com o transporte do Firebase simulado. As capturas ficam em `artifacts/`.
