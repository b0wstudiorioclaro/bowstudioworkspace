# BØW Studio Gestão | Checklist LGPD

Rascunho para revisão jurídica de 02/12/2026. Controlador proposto [RAZÃO SOCIAL], [CNPJ]. Canal do encarregado [E-MAIL DO ENCARREGADO/DPO].

## Inventário de operações

| Operação | Pessoas e dados | Finalidade e base legal a confirmar | Operadores e armazenamento | Retenção proposta para validação |
| --- | --- | --- | --- | --- |
| Cadastro e sessão | Equipe. UID, nome, e-mail, perfil, registro de aceite, token de renovação | Autorizar o uso durante o vínculo. Art. 7º, V. Proteger o acesso. Art. 7º, IX, após avaliação de legítimo interesse | Google Firebase Authentication, Google Identity Services quando usado, Realtime Database e armazenamento de sessão | Enquanto a conta estiver ativa. Revisar os pedidos pendentes ou recusados em 90 dias. Definir retenção do aceite para exercício regular de direitos |
| Relacionamento comercial | Clientes, leads e contatos. Identificação, contatos, propostas e histórico | Atender pedidos e executar contratos. Art. 7º, V. Contato comercial por legítimo interesse, quando cabível. Art. 7º, IX | Firebase Realtime Database. IndexedDB no modo local | Revisão de leads inativos em 12 meses. Durante o contrato e enquanto houver finalidade documentada para clientes |
| Operação | Clientes, equipe e prestadores. Projetos, demandas, agenda, comentários, responsáveis e arquivos | Entregar e gerenciar o trabalho. Art. 7º, V. Registrar ações relevantes para segurança. Art. 7º, IX, conforme avaliação | Firebase Realtime Database, cache local quando acionado | Durante a prestação de serviço. Revisar arquivos e históricos 12 meses após o encerramento, considerando contrato, direitos e obrigações |
| Contratos, fiscal e financeiro | Clientes, sócios e prestadores. CNPJ ou CPF quando cadastrado, contratos, contas, despesas e pró-labore | Cumprir obrigações fiscais e legais, gerir pagamentos e exercer direitos. Art. 7º, II, V e VI | Firebase Realtime Database no escopo financeiro. Perfis Administrador e Financeiro | Prazos fiscais, contratuais e prescricionais aplicáveis por tipo de documento. Confirmar tabela com contabilidade e jurídico |
| Exercício de direitos | Titulares e equipe. Identidade, solicitação, data e resposta | Atender e comprovar o atendimento de direitos. Art. 7º, II e VI | Realtime Database e canal institucional de atendimento | Manter enquanto o pedido estiver em atendimento. Definir prazo de prova de atendimento e exclusão posterior |
| Interface e armazenamento | Usuários. Tema, filtros, consentimento e cache da interface | Operação da sessão e preferências. Art. 7º, V ou IX, conforme finalidade. Consentimento para futuras categorias analíticas e de marketing. Art. 7º, I | GitHub Pages, navegador, service worker e IndexedDB | Sessão até saída ou término no navegador. Preferências até alteração ou limpeza. Cache da interface substituído por versão |
| Briefings de clientes | Representante do cliente: nome, e-mail, WhatsApp e respostas sobre o negócio | Planejar o serviço contratado ou proposto. Confirmar base legal (execução de contrato ou procedimentos preliminares) | Realtime Database (`briefingLinks`, `briefingResponses`), leitura restrita a perfis aprovados. Rascunho só no navegador de quem responde | Propor retenção pelo período do contrato. Excluir o briefing apaga link e respostas |
| IA, se habilitada | Equipe e pessoas citadas no contexto mínimo aprovado. Texto e métricas pertinentes | Produzir rascunhos revisados por pessoa. Confirmar base por finalidade e informar titulares antes da ativação | Backend de IA e fornecedor do modelo, sujeitos a avaliação. Sem anexos, dados fiscais ou chaves no frontend | Confirmar retenção por endpoint e contrato do operador. Conservar no histórico interno apenas eventos de uso e ações confirmadas |

Os intervalos acima orientam a revisão. O aplicativo registra pedidos e aceites. A administração conduz a revisão de conteúdo, os prazos, a eliminação de cópias e o atendimento dos titulares.

## Controles no código

- Os cadastros registram versões e data do aceite. As regras restringem leitura ao titular autenticado e aos administradores autorizados.
- **Configurações → Meus dados** exporta os dados da conta e envia pedidos de exclusão à administração. **Solicitações de privacidade** mostra esses pedidos aos administradores.
- Administrador e Financeiro podem exportar, anonimizar ou excluir cadastros de clientes e leads. A anonimização limpa campos do cadastro e nomes replicados nos vínculos. Revise textos livres, registros fiscais, anexos de outros registros, exportações anteriores e backups em um atendimento real.
- O banner registra a escolha por versão e data. Analíticos e marketing partem desligados. O código atual não carrega ferramentas dessas categorias.

## Pendências de revisão e operação

- [ ] Preencher razão social, CNPJ, canal do encarregado e vigência nos documentos públicos. Aprovar Termos de Uso, Política de Privacidade e Política de Cookies.
- [ ] Confirmar bases legais por finalidade e registrar teste de legítimo interesse para gestão de acessos e eventual prospecção.
- [ ] Identificar regiões, subprocessadores, papéis e contratos de Google Firebase, Google Identity Services, GitHub e eventual provedor de IA. Definir mecanismo de transferência conforme art. 33 da LGPD e regulamentação da ANPD.
- [ ] Aprovar retenção, backups, descarte, bloqueio por obrigação de conservação e guarda do histórico de atendimento. Incluir solicitações rejeitadas e arquivos exportados.
- [ ] Definir quem verifica a identidade, responde às solicitações, revisa vínculos e registra a conclusão. Validar a exclusão de uma conta de teste no Auth e nos sistemas associados.
- [ ] Definir responsáveis e procedimento para incidentes. Revisar as permissões administrativas e os acessos financeiros em contas de teste.
- [ ] Avaliar o uso de IA antes da ativação. Documentar minimização, revisão humana, contrato do fornecedor, transferência e descarte.
- [ ] Testar os documentos, o fluxo de acesso e as regras em ambiente de homologação antes de aprovar a publicação.

Referências oficiais [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm), [Guia de Cookies da ANPD](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia_orientativo_cookies_e_protecao_de_dados_pessoais) e [Transferência Internacional da ANPD](https://www.gov.br/anpd/pt-br/assuntos/assuntos-internacionais/transferencia-internacional-de-dados).
