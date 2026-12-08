# Agentes de IA

O painel **Agentes** mantém a conversa na sessão da página. Toda gravação passa por prévia e confirmação, e o histórico da demanda e a atividade identificam o agente que criou o registro.

| Agente | O que faz | Perfis |
| --- | --- | --- |
| Assistente de Demandas | Converte um pedido em até cinco demandas acionáveis | Todos |
| Análise de Briefing | Lê as respostas do cliente pelo token, resume objetivo, público, tom, prazos e verba, aponta lacunas e propõe até cinco demandas vinculadas ao briefing, ao cliente e ao projeto | Todos |
| Social Media | Rascunha legendas, roteiros, pautas e calendários | Todos |
| Resumo do Cliente ou Projeto | Consulta situação, atrasos e próximos prazos do vínculo | Todos |
| Tráfego Pago | Interpreta métricas da campanha e valores informados | Todos |
| Financeiro | Resume caixa e recebíveis e redige textos de cobrança | Administrador e Financeiro |

## Backend

`functions/` usa Firebase Cloud Functions de 2ª geração. A função `bowAgents` verifica o token de identidade e o perfil no Realtime Database e limita cada usuário a 20 solicitações por dia UTC, com intervalo mínimo de 3,5 segundos. O registro de uso guarda UID, perfil, agente e contagem de tokens, sem o conteúdo das mensagens.

O modelo é o Claude Opus 5.5 (`claude-opus-5-5`), pela API da Anthropic, com o SDK oficial `@anthropic-ai/sdk` em versão fixa, saída estruturada em JSON, esforço `medium` e fallback automático do servidor quando o modelo recusa um pedido. O contexto enviado não leva anexos, links, e-mails, CPF ou CNPJ.

## Custo

O plano Blaze é necessário para Cloud Functions. A US$ 4 por milhão de tokens de entrada e US$ 20 por milhão de saída, 1.000 chamadas com 2.500 tokens de entrada e cerca de 1.500 de saída (incluindo o raciocínio) custam por volta de US$ 40. Para reduzir, defina `AGENTS_MODEL` como `claude-sonnet-5-5`. Consulte os [preços da Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) e [do Firebase](https://firebase.google.com/pricing/).

## Implantação

1. Homologue em um projeto Firebase de teste com contas Administrador, Financeiro e Operações, dados fictícios e alertas de orçamento. Valide com o jurídico a região de processamento, a retenção e a transferência internacional ([tratamento de dados da Anthropic](https://privacy.anthropic.com/)).
2. Instale as dependências com `npm ci --prefix functions`. O hook de pré-implantação copia `app/domain.js` e `app/briefing-forms.js` para o pacote.
3. Crie uma chave em [console.anthropic.com](https://console.anthropic.com/) e guarde-a no Secret Manager: `firebase functions:secrets:set ANTHROPIC_API_KEY --project <projeto>`. Nunca coloque a chave no código nem em `firebase-config.json`.
4. Configure `AGENTS_ORIGINS` com as origens HTTPS autorizadas, separadas por vírgula. `AGENTS_MODEL` troca o modelo Claude.
5. Publique com `firebase deploy --only functions:agents --project <projeto>`. Confirme que a identidade de execução pode consultar o Auth e o Realtime Database e atualizar o limite por usuário.
6. Preencha `agentsEndpoint` em `firebase-config.json` com o HTTPS de `bowAgents` e autorize somente esse endpoint no `connect-src` do `index.html`. Rode `npm run build` e teste uma gravação iniciada pela prévia.
