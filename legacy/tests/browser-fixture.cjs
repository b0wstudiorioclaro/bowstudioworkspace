'use strict';
// Dados fictícios para validar o workspace local. Nenhum endpoint de produção é usado.
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const D = require(path.join(ROOT, 'app/domain.js'));

const today = new Date();
const iso = d => D.iso(d);
const rel = n => D.shift(D.nowDay(), n);
const day = (m, d) => `${today.getFullYear()}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

function build() {
  const source = {
    clients: [
      { id: 61, name: 'Linha Arquitetura', clientCategory: 'Projeto', status: 'Ativo', service: 'Website, Identidade visual', value: 18500, startDate: rel(-50), phone: '19999990000', email: 'contato@linha.test', contact: 'Marina Souza' },
      { id: 62, name: 'Casa Vértice', clientCategory: 'Serviço', status: 'Ativo', service: 'Social Media, Tráfego Pago', value: 4200, startDate: rel(-90) },
      { id: 63, name: 'Rumo Café', clientCategory: 'Serviço', status: 'Ativo', service: 'Social Media, Motion', value: 3200, startDate: rel(-120) },
      { id: 64, name: 'Clínica Norte', clientCategory: 'Projeto', status: 'Ativo', service: 'Landing page', value: 6500, startDate: rel(-10) }
    ],
    partners: [
      { id: 81, name: 'Joana Mendes', role: 'Direção de arte', skills: 'Branding, UI Design' },
      { id: 82, name: 'Carlos Silva', role: 'Mídia paga', skills: 'Meta Ads, Google Ads' },
      { id: 83, name: 'Lia Nunes', role: 'Conteúdo', skills: 'Social Media, Copywriting' }
    ],
    services: [
      ['Revisar wireframes', 61, 'Website', 'Em andamento', 2, 81],
      ['Aprovar pauta do mês', 62, 'Social Media', 'Aguardando aprovação', 1, 83],
      ['Editar Reel de apresentação', 63, 'Edição de vídeo', 'Aguardando material', -2, 83],
      ['Revisar criativos da campanha', 62, 'Tráfego Pago', 'Pendente', 3, 82],
      ['Enviar propostas de logo', 61, 'Identidade Visual', 'Concluído', -3, 81],
      ['Publicar carrossel Vértice', 62, 'Social Media', 'Agendado', 4, 83],
      ['Configurar métricas da LP', 64, 'Website', 'Em andamento', 6, 82],
      ['Ajustar cartela de mídia', 62, 'Revisão', 'Pausado', -1, 83]
    ].map(([title, clientId, category, status, delta, partner], i) => ({ id: 101 + i, title, clientId, category, status, priority: i % 3 ? 'Normal' : 'Alta',
      responsiblePartnerId: partner, date: rel(delta), time: '14:00', notes: 'Verificar materiais e referências antes de avançar.' })),
    incomes: [
      ['Identidade Linha Arquitetura', 61, 12500, 'Recebido', -20], ['Conteúdo do mês', 62, 4200, 'Recebido', -8],
      ['Mensalidade Rumo Café', 63, 3200, 'Recebido', -5], ['Landing page Clínica Norte', 64, 6500, 'Pendente', 6], ['Etapa 2 do site Linha', 61, 4800, 'Pendente', 12]
    ].map(([description, clientId, value, status, delta], i) => ({ id: 200 + i, description, clientId, value, status, due: rel(delta), method: 'Pix' })),
    expenses: [
      { id: 250, description: 'Ferramentas do estúdio', value: 650, status: 'Pago', category: 'Ferramentas', due: rel(-12) },
      { id: 251, description: 'Pró-labore do mês', value: 3300, status: 'Pago', category: 'Pagamento Pró-labore', due: rel(-6) },
      { id: 253, description: 'Aluguel do estúdio', value: 2100, status: 'Pendente', category: 'Fixo', due: rel(4) }
    ],
    cashEntries: [{ id: 271, description: 'Saldo inicial', type: 'in', value: 500, date: rel(-60) }],
    projects: [{ id: 'lp-norte', name: 'Landing page Clínica Norte', clientId: 64, category: 'Landing page', status: 'Em andamento', priority: 'Alta', startDate: rel(-5), endDate: rel(10),
      deliverables: [{ id: 'd1', title: 'Layout', status: 'Em andamento', tasks: [{ id: 't1', title: 'Wireframe', status: 'Concluído' }, { id: 't2', title: 'Visual', status: 'Pendente' }] }] }],
    events: [{ id: 301, title: 'Reunião de alinhamento Casa Vértice', clientId: 62, date: rel(1), time: '10:00' }],
    leads: [{ id: 401, company: 'Studio Pilates Ritmo', contact: 'Ana', service: 'Social Media', stage: 'Proposta enviada', nextContact: rel(2), value: 2800 }],
    campaigns: [{ id: 501, name: 'Leads Clínica Norte', clientId: 64, platform: 'Meta Ads', status: 'Ativa', impressions: 52000, clicks: 1300, leads: 84, investment: 1800 }]
  };
  const data = D.migrateLegacy(source);
  const encoded = D.encode(data);
  const revision = 'fixture-1';
  return { operations: { ...encoded.operations, revision }, finance: { ...encoded.finance, revision } };
}

module.exports = { build };
