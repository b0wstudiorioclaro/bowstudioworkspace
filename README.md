# BØW Studio Gestão

Workspace interno do BØW Studio: clientes, briefings, projetos, demandas, calendário, social media, tráfego pago, CRM, financeiro e agentes de IA. O frontend é estático (HTML, CSS e JavaScript, compatível com GitHub Pages), com Firebase Authentication, Realtime Database e Cloud Functions.

## Começar

Com Node.js 22 ou superior:

```sh
npm start        # servidor local em http://127.0.0.1:4173/
npm test         # testes de domínio, briefings e agentes
npm run build    # valida e gera dist/ para hospedagem
```

- **Workspace local** (`?local=1`, só em localhost): guarda os registros no IndexedDB do endereço e da porta usados. O usuário `admin` usa a senha de `BOW_LOCAL_ADMIN_PASSWORD` em `.env.local`, que nunca vai para o repositório.
- **Trazer dados da versão publicada**: na versão online, **Configurações → Backup e migração → Baixar backup (.json)**. Na prévia local, **Importar backup JSON** na Visão geral. O app também aceita uma exportação do Realtime Database com o nó `bow_studio_v7`.

## Estrutura

| Arquivo | Responsabilidade |
| --- | --- |
| `app/domain.js` | Modelo e regras de negócio (também copiado para as functions) |
| `app/store.js` | Autenticação, autorização e persistência (Firebase REST ou IndexedDB local) |
| `app/workspace.js` | Navegação, shell e registro de páginas e ações |
| `app/components.js` | Componentes de interface |
| `app/theme.css` | Tokens, fontes e estilos do workspace |
| `app/briefing-forms.js` | Perguntas dos briefings, compartilhadas com a página pública e o agente |
| `briefing.html` | Página pública que o cliente usa para responder o briefing |
| `database.rules.json` | Autorização efetiva no Realtime Database |
| `functions/` | Backend dos agentes de IA |

## Regras de negócio

- **Progresso do projeto.** Tarefas concluídas divididas pelo total considerado, arredondado. Uma tarefa com subtarefas ativas conta pelas subtarefas. Demandas vinculadas a um entregável entram uma vez. Itens cancelados ou arquivados ficam fora.
- **Caixa.** O saldo real soma recebimentos confirmados e entradas manuais e deduz despesas pagas e saídas manuais. Pró-labore pago entra nas despesas uma vez. O saldo projetado inclui as contas pendentes. O período usa a data efetiva de confirmação e recorre ao vencimento em lançamentos antigos.
- **Cronograma.** Em Demandas ou na ficha do cliente, cole a lista simples ou Markdown no gerador. Uma linha como `Seg 30/11, ter 01/12 · 18h: Stories` cria uma tarefa por data, e vários horários na mesma linha geram tarefas separadas. Títulos, divisões de semana e orientações sem data ficam fora. O ano vem do período da mensagem e a hora do texto é mantida. Ações condicionadas ao expediente são listadas para confirmação antes da importação. A exportação gera PDF A4.
- **Social Media.** O calendário mostra as datas do planejamento. O registro manual da publicação grava data e hora e conclui a demanda.
- **Tráfego Pago.** CPL = investimento ÷ leads, CPC = investimento ÷ cliques, CTR = cliques ÷ impressões, com os valores informados por campanha e período. Investimento de mídia fica no acompanhamento de campanhas. Honorários entram em contas a receber.
- **Documentos.** A nota de cobrança é um documento A4 sem valor fiscal. A opção de lançar a cobrança cria uma conta pendente vinculada à referência da nota.
- **Briefings.** Questionários de Landing page, Social media, Tráfego pago e Identidade visual, combináveis ou **Completo**. "Sobre a empresa" aparece uma vez por link. O status vem do envio, da resposta, do prazo e da análise. A exclusão apaga o link e as respostas e mantém, sem o vínculo, os projetos e as demandas criados a partir dele.

## Briefings para clientes

Em **Briefings**, ou em **Enviar briefing** na ficha do cliente, escolha os serviços, o cliente e o prazo. O workspace gera o link `briefing.html?t=<token>` e oferece envio por WhatsApp, e-mail ou cópia.

- O cliente responde sem conta, em etapas, pelo celular ou pelo computador. O rascunho fica salvo no navegador dele até o envio.
- O token tem 144 bits aleatórios. Os links não podem ser listados, a resposta é gravada uma vez, só com o link aberto e no prazo, e só a equipe aprovada lê as respostas.
- Com a resposta: **Analisar com IA**, **Criar projeto**, **Criar demandas iniciais** e **Copiar respostas**.
- No workspace local, o link funciona só no mesmo navegador. O cliente precisa do workspace conectado.

## Acesso

A conta `bowstudiorioclaro@gmail.com` recebe o perfil de Administrador no primeiro acesso com o e-mail confirmado e aprova a equipe em **Configurações → Gerenciar acessos**. Perfis: Administrador, Financeiro e Operações. Operações não recebe dados financeiros, contratos nem dados fiscais.

## Quando o workspace não conecta

1. **"O acesso na nuvem precisa da configuração Web do Firebase"**: falta a `apiKey` (pública, começa com `AIza`) em `firebase-config.json`.
2. **"Este método de acesso precisa ser ativado"**: ative E-mail/Senha (e Google) em **Authentication → Sign-in method**.
3. **"Seu perfil não tem acesso a estes dados"**: as regras de `database.rules.json` não foram publicadas ou a conta não tem perfil em `bow_studio_v8/members`.
4. **Agentes indisponíveis**: a função `bowAgents` não foi implantada ou `agentsEndpoint` está vazio.
5. **O cliente não abre o briefing**: o link foi gerado no workspace local, foi encerrado ou venceu.

## Documentação

- [Implantação, perfis, sincronização, PWA e validação](./docs/implantacao.md)
- [Entrar com Google](./docs/google-sign-in.md)
- [Agentes de IA](./docs/agentes.md)
- [Checklist de LGPD](./docs/lgpd-checklist.md)
- [Auditoria v9](./docs/auditoria-v9.md)
