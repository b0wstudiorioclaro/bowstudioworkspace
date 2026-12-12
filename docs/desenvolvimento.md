# Desenvolvimento

Instruções técnicas que antes ficavam no README. Para ligar o banco compartilhado e as contas da equipe, veja [supabase.md](./supabase.md).

Workspace interno do BØW Studio: clientes, briefings, projetos, demandas, quadro, calendário, aprovações, social media, tráfego pago, landing pages, CRM, financeiro, relatórios e equipe.

Frontend estático em **React + Vite + TypeScript + Tailwind**, publicado no GitHub Pages. Não há servidor Node, Express ou Firebase.

## Começar

Com Node.js 22 ou superior:

```sh
npm install
npm run dev        # http://localhost:5173/
npm run build      # gera dist/ para hospedagem estática
npm run preview    # serve a build em http://localhost:4173/
```

### Login

Sem configuração, o app usa um banco **SQLite local** (sql.js) salvo no IndexedDB do navegador.

| Usuário | Senha |
| --- | --- |
| `admin` | `admin` |

Troque a senha em **Perfil** no primeiro acesso. Em **Configurações → Equipe**, os sócios criam os acessos da equipe (usuário e senha) e redefine senhas esquecidas. As senhas ficam guardadas com hash PBKDF2-SHA256.

O modo local guarda os dados **somente neste navegador**. Outro computador ou navegador começa vazio. Para levar os dados, use o backup.

### Backup e migração

Em **Configurações → Backup**:

- **Baixar banco (.sqlite)** e **Restaurar banco**: cópia completa do SQLite, incluindo usuários e anexos.
- **Exportar JSON**: registros legíveis em JSON.
- **Importar dados da versão anterior**: aceita o backup `.json` da versão antiga (pasta `legacy/`) ou a exportação do nó `bow_studio_v7`. Os IDs de origem são preservados e duplicatas são ignoradas.

## Modo equipe (Supabase, opcional)

Para vários computadores acessarem os mesmos dados, conecte um projeto Supabase:

1. Rode as migrações de `supabase/migrations/` no SQL Editor, em ordem.
2. Copie `.env.example` para `.env.local` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` (Project Settings → API).
3. Em Authentication → URL Configuration, cadastre o endereço publicado.

Com as duas variáveis preenchidas, o app passa a usar Supabase Auth, Postgres e RLS multi-tenant (papéis owner, admin, manager, collaborator e client). O cadastro é feito por convite. Nunca coloque a `service_role`, a secret key ou a senha do banco no frontend ou no repositório.

## Publicação

O workflow `.github/workflows/deploy.yml` gera a build e publica no GitHub Pages a cada push na `main`. Em Settings → Pages, escolha **GitHub Actions** como origem. Para o modo equipe, cadastre `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` em Settings → Secrets and variables → Actions → Variables. Sem elas, a versão publicada usa o modo local.

## Estrutura

| Caminho | Responsabilidade |
| --- | --- |
| `src/lib/supabase.ts` | Escolhe Supabase ou SQLite local e traduz erros |
| `src/lib/local/` | Banco SQLite local: esquema, consultas, login, arquivos e sincronização entre abas |
| `src/utils/domain.ts` | Regras de negócio (atraso, progresso, caixa, métricas de tráfego) |
| `src/utils/permissions.ts` | Permissões por papel |
| `src/contexts/` | Sessão, organização, tema, avisos e confirmações |
| `src/components/` | Componentes de interface e formulários |
| `src/features/` | Telas por módulo |
| `supabase/migrations/` | Esquema Postgres, RLS e funções do modo equipe |
| `legacy/` | Versão anterior, mantida para consulta e migração |

## Regras de negócio

- **Atraso** vem do prazo, do horário e do status. A coluna de status nunca grava "atrasado".
- **Progresso do projeto**: demandas e entregáveis concluídos sobre o total considerado. Cancelados e arquivados ficam fora.
- **Caixa real** soma recebimentos confirmados e deduz despesas pagas. Contas pendentes entram só no saldo projetado. Pró-labore pago conta uma vez.
- **Tráfego pago**: CPL = investimento ÷ leads, CPC = investimento ÷ cliques, CTR = cliques ÷ impressões.
- **Briefings**: o link público deixa o cliente responder sem login. A resposta gera aviso para a equipe.
- **Exclusão** sempre pede confirmação e desfaz os vínculos sem apagar registros independentes.

## Testes

```sh
npm test           # regras de negócio
npm run test:db    # RLS do Postgres com PGlite
npm run lint
npm run build
BOW_TEST_URL=http://localhost:4173/ node tests/e2e/local-mode.mjs   # fluxo completo no navegador (Playwright)
```

As capturas do teste ficam em `artifacts/`.
