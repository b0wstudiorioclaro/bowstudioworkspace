/**
 * Processo padrão de um projeto. Cada etapa escolhida no escopo vira um entregável do projeto
 * (tabela project_deliverables), com status próprio: pendente, em andamento ou concluído.
 * A função app.onboard_contract (Postgres) usa a mesma lista: altere as duas juntas.
 */
export const PROJECT_STAGES = ['Reunião de briefing', 'Reunião de arquitetura de informação', 'Primeiro protótipo', 'Desenvolvimento', 'Ajustes finos', 'Entrega'];
