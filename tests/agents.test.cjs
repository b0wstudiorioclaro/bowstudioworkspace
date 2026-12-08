'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mockService } = require('./agents-fixture.cjs');
const tree = {
  members: { ops: { role: 'operations' } },
  data: {
    operations: {
      clients: { r_61: { id: 61, name: 'Estúdio cliente', service: 'Conteúdo', cnpj: '12.345.678/0001-99' } },
      projects: { 'r_legacy-61': { id: 'legacy-61', name: 'Site', clientId: 61, files: ['data:image/png;base64,aaaa'] } }
    }
  }
};
const request = (text = 'Monte a pauta') => ({ authorization: 'Bearer fixture-ops', body: {
  agent: 'demands', text, context: { clientId: '61', projectId: 'legacy-61' }
} });

test('agente valida autenticação, perfil e limite antes de consultar registros', async () => {
  const service = mockService(tree, { take: async () => false, read: async () => assert.fail('Leitura antecipada') });
  await assert.rejects(service({ ...request(), authorization: '' }), { status: 401 });
  await assert.rejects(service({ ...request(), authorization: 'Bearer inválido' }), { status: 401 });
  await assert.rejects(service({ ...request(), authorization: 'Bearer fixture-unknown' }), { status: 403 });
  await assert.rejects(service(request()), { status: 429 });
});

test('assistente usa vínculos autorizados e prepara rascunhos sem dados fiscais ou anexos', async () => {
  let input, usage;
  const service = mockService(tree, {
    generate: async data => {
      input = JSON.stringify(data);
      return { result: { message: 'Rascunho', drafts: [{ title: 'Pauta', date: '2026-02-31', time: '25:61', priority: 'X', checklist: ['Revisar'] }] } };
    },
    report: async data => { usage = data; }
  });
  const response = await service(request('Prepare o post. 123.456.789-10, 12.345.678/0001-99, data:image/png;base64,AAAA e pessoa@fixture.test'));
  assert.match(input, /Estúdio cliente/);
  assert.doesNotMatch(input, /base64|123\.456|345\.678|pessoa@fixture|cnpj/);
  assert.equal(response.clientId, '61');
  assert.equal(response.projectId, 'legacy-61');
  assert.equal(response.drafts[0].priority, 'Normal');
  assert.equal(response.drafts[0].date, '');
  assert.equal(response.drafts[0].time, '');
  assert.equal(usage.uid, 'ops');
  assert.equal(Object.hasOwn(usage, 'text'), false);
});

test('separa o Financeiro de Operações antes de ler dados e envia somente totais calculados', async () => {
  const paths = [];
  let context;
  const service = mockService({ members: { ops: {role:'operations'}, fin: {role:'finance'} } }, {
    read: async path => {
      paths.push(path);
      return path.endsWith('/incomes') ? [{value:250,status:'Recebido',paidAt:'2026-11-15',description:'Nome particular',cnpj:'000123'}] : [];
    },
    generate: async ({input}) => {
      context = input.context;
      return { result:{ message:'Resumo',drafts:[] } };
    },
    now: () => Date.parse('2026-11-18T15:00:00Z')
  });
  const body = { agent:'finance', text:'Resuma o caixa', context:{clientId:'61'} };
  await assert.rejects(service({authorization:'Bearer fixture-ops',body}),{status:403});
  assert.deepEqual(paths,[]);
  await service({authorization:'Bearer fixture-fin',body});
  assert.equal(paths.length,3);
  assert.ok(paths.every(path => path.startsWith('data/finance/')));
  assert.equal(context.balance,250);
  assert.equal(context.monthlyIncome,250);
  assert.doesNotMatch(JSON.stringify(context),/Nome particular|000123|cnpj/);
});

test('os demais agentes usam briefing, demandas vinculadas e métricas informadas sem ler o financeiro', async () => {
  const captures = [];
  const service = mockService({
    ...tree,
    data: { operations: { ...tree.data.operations,
      services: { r_2:{ id:2,clientId:61,projectId:'legacy-61',title:'Fechar pauta',date:'2026-11-17',status:'Pendente',notes:'Alinhar com a equipe',mediaData:'data:image/png;base64,AAAA' } },
      campaigns: { r_3:{ id:3,name:'Campanha',leads:10,clicks:200,impressions:5000,investment:123456 } }
    } }
  }, {
    generate: async ({input,instructions}) => {
      captures.push({ context:input.context,instructions });
      return { result:{ message:'Rascunho', drafts:[{title:'Somente uma sugestão'}] } };
    },
    now: () => Date.parse('2026-11-18T15:00:00Z')
  });
  const ask = (agent,context) => service({authorization:'Bearer fixture-ops',body:{agent,text:'Prepare um rascunho',context}});
  assert.deepEqual((await ask('social',{demandId:'2'})).drafts,[]);
  assert.equal(captures[0].context.demand.briefing,'Alinhar com a equipe');
  assert.doesNotMatch(JSON.stringify(captures[0]),/mediaData|base64/);
  await ask('summary',{projectId:'legacy-61'});
  assert.equal(captures[1].context.summary.overdue,1);
  assert.equal(captures[1].context.summary.next[0].title,'Fechar pauta');
  await ask('traffic',{campaignId:'3',metrics:{investment:500}});
  assert.equal(captures[2].context.metrics.cpl,50);
  assert.equal(captures[2].context.metrics.cpc,2.5);
  assert.equal(captures[2].context.metrics.ctr,0.04);
  await ask('traffic',{campaignId:'3'});
  assert.equal(captures[3].context.metrics.investment,null);
});
