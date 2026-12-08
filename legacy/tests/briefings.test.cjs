'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const D = require('../app/domain.js');
const F = require('../app/briefing-forms.js');
const { mockService } = require('./agents-fixture.cjs');

test('briefing completo reúne os quatro serviços e mostra a parte da empresa uma vez', () => {
  assert.deepEqual(F.sectionsFor(F.TYPE_IDS), ['company', 'landing', 'social', 'traffic', 'identity', 'closing']);
  assert.deepEqual(F.sectionsFor(['identity', 'xyz', 'social']), ['company', 'social', 'identity', 'closing']);
  assert.equal(F.typesLabel(F.TYPE_IDS), 'Completo');
  assert.equal(F.typesLabel(['social', 'traffic']), 'Social media + Tráfego pago');
});

test('respostas aceitam só opções existentes, respeitam limites e apontam obrigatórias', () => {
  const answers = F.sanitize(['social'], {
    company: { company: '  Casa Vértice  ', about: 'x'.repeat(5000), injected: 'ignorar' },
    social: { networks: ['Instagram', 'Orkut'], frequency: 'Toda hora', tone: '' },
    traffic: { goal: 'Gerar leads' }
  });
  assert.equal(answers.company.company, 'Casa Vértice');
  assert.equal(answers.company.about.length, F.LIMITS.long);
  assert.equal(answers.company.injected, undefined);
  assert.equal(answers.social.networks, 'Instagram');
  assert.equal(answers.social.frequency, undefined);
  assert.equal(answers.traffic, undefined);
  assert.deepEqual(F.missing(['social'], answers).map(item => item.question), ['contactName']);
  const text = F.asText(['social'], answers);
  assert.match(text, /## Social media\nRedes sociais que vamos gerenciar: Instagram/);
});

test('tokens do link são aleatórios e seguem o formato aceito pelas regras', () => {
  const tokens = new Set(Array.from({ length: 50 }, F.newToken));
  assert.equal(tokens.size, 50);
  for (const token of tokens) assert.ok(F.validToken(token));
  assert.equal(F.validToken('curto'), false);
  assert.equal(F.validToken('a/b'.repeat(10)), false);
});

test('status do briefing deriva do envio, da resposta, do prazo e da análise', () => {
  const now = new Date('2026-12-07T12:00:00');
  assert.equal(D.briefingStatus({}, null, now), 'Rascunho');
  assert.equal(D.briefingStatus({ sentAt: 'x', expiresAt: '2026-12-10' }, null, now), 'Aguardando resposta');
  assert.equal(D.briefingStatus({ sentAt: 'x', expiresAt: '2026-12-01' }, null, now), 'Expirado');
  assert.equal(D.briefingStatus({ sentAt: 'x', closedAt: 'y' }, null, now), 'Encerrado');
  assert.equal(D.briefingStatus({ sentAt: 'x', expiresAt: '2026-12-01' }, { submittedAt: 1 }, now), 'Respondido');
  assert.equal(D.briefingStatus({ sentAt: 'x', respondedAt: 'z', reviewedAt: 'w' }, null, now), 'Analisado');
});

test('excluir briefing preserva projeto e demandas e excluir cliente desfaz o vínculo do briefing', () => {
  const data = D.blank();
  data.clients.push({ id: 1, name: 'Clínica Norte' });
  data.projects.push({ id: 'p1', name: 'Landing', clientId: 1, briefingId: 9 });
  data.services.push({ id: 2, title: 'Wireframe', clientId: 1, projectId: 'p1', briefingId: 9 });
  data.briefings.push({ id: 9, title: 'Briefing LP', clientId: 1, projectId: 'p1', token: F.newToken(), types: ['landing'] });
  data.activity.push({ id: 'a', text: 'Enviou', target: 'briefing-open', targetId: 9 });
  const encoded = D.encode(data);
  assert.ok(encoded.operations.briefings.r_9);
  assert.equal(D.decode(encoded).briefings[0].title, 'Briefing LP');
  D.removeRecord(data, 'briefings', 9);
  assert.equal(data.briefings.length, 0);
  assert.equal(D.find(data.projects, 'p1').briefingId, undefined);
  assert.equal(D.find(data.services, 2).briefingId, undefined);
  assert.equal(data.activity[0].target, undefined);
  data.briefings.push({ id: 10, title: 'Outro', clientId: 1, projectId: 'p1' });
  D.removeRecord(data, 'projects', 'p1');
  assert.equal(D.find(data.briefings, 10).projectId, undefined);
  D.removeRecord(data, 'clients', 1);
  assert.equal(D.find(data.briefings, 10).clientId, undefined);
  assert.ok(D.canRemove('briefings', false));
});

test('agente de briefing lê as respostas pelo token e devolve demandas para revisão', async () => {
  const token = F.newToken();
  let input;
  const tree = {
    members: { ops: { role: 'operations' } },
    briefingResponses: { [token]: { submittedAt: 1, answers: {
      company: { company: 'Clínica Norte', contactWhatsapp: '19 99999-0000', website: 'https://clinica.test' },
      landing: { goal: 'Captar contatos (leads)', offer: 'Avaliação gratuita' }
    } } },
    data: { operations: {
      clients: { r_64: { id: 64, name: 'Clínica Norte', service: 'Landing page' } },
      briefings: { r_9: { id: 9, title: 'Briefing LP', clientId: 64, token, types: ['landing'] }, r_10: { id: 10, title: 'Sem resposta', token: F.newToken(), types: ['social'] } }
    } }
  };
  const service = mockService(tree, { generate: async data => { input = data; return { result: { message: 'Resumo', drafts: [{ title: 'Wireframe', priority: 'Alta', checklist: ['Seções'] }] } }; } });
  const ask = briefingId => service({ authorization: 'Bearer fixture-ops', body: { agent: 'briefing', text: 'Analise', context: { briefingId } } });
  const result = await ask('9');
  assert.equal(result.briefingId, '9');
  assert.equal(result.clientId, '64');
  assert.equal(result.drafts[0].title, 'Wireframe');
  assert.equal(input.input.context.briefing.services, 'Landing page');
  assert.match(JSON.stringify(input.input.context), /Avaliação gratuita/);
  assert.doesNotMatch(JSON.stringify(input.input.context), /clinica\.test/);
  await assert.rejects(ask('10'), { status: 400 });
  await assert.rejects(ask('77'), { status: 400 });
});
