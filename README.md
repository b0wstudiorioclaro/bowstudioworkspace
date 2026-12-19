# BØW Studio Gestão

Workspace interno do BØW Studio para organizar clientes, briefings, projetos, mapas mentais, demandas, quadro, calendário, aprovações, social media, tráfego pago, landing pages, propostas, contratos, CRM, financeiro, relatórios e equipe.

Cada sócio e cada funcionário entra com a própria conta. Os sócios decidem, área por área, o que cada pessoa vê e edita.

## Contratos e mapas mentais

Em **Operações → Contratos**, crie um rascunho, escreva o texto ou anexe um PDF ou DOCX de até 5 MB. O documento pode usar os dados do cadastro de um cliente. Cada contrato mantém a própria versão desses dados e o cadastro continua sendo a origem dos valores de cobrança.

- **Enviar para assinatura** gera um link. Copie e compartilhe somente com a pessoa que vai assinar. O link permite um aceite e expira em até 14 dias ou ao fim da vigência, o que ocorrer primeiro. Revogue o link para voltar a editar.
- A assinatura eletrônica registra o nome e o e-mail declarados, o aceite, a data e o desenho opcional. Quem tiver o link pode assinar. O fluxo dispensa login e não valida a identidade por certificado digital ou confirmação de e-mail.
- O cliente pode baixar a cópia ao concluir. O original fica separado e a cópia exportada inclui seu SHA-256. Para guardar um documento já assinado, anexe o original e use **Registrar assinatura externa**.
- O acesso interno segue a permissão de **Financeiro**. No modo local, o link funciona no mesmo perfil do navegador. Para assinar em outro dispositivo, use o [modo equipe com Supabase](docs/supabase.md).

Em **Workspace → Mapa mental**, escolha **Novo mapa**, dê um nome e, se quiser, vincule um projeto. Selecione um tópico para adicionar um filho, anotar ou criar uma demanda. As setas mudam a seleção, F2 edita o tópico e a tecla + cria um filho. O modo aula percorre os tópicos com as setas. A exportação gera uma imagem PNG ou um roteiro TXT com anotações.

Os mapas seguem a permissão de **Demandas**. Cada tópico gera no máximo uma demanda por vez. Excluir o tópico ou mapa mantém a demanda no workspace.

Para validar em uma cópia local, rode `npm run build`, sirva a prévia com `npm run preview -- --port 4300` e execute `node tests/e2e/contracts-maps.mjs` com o Chromium do Playwright instalado.
