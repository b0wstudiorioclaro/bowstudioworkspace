'use strict';

const fs = require('node:fs');
const D = require('../app/domain.js');
const { createAgentService } = require('../functions/agent-service.cjs');

function mockService(tree, hooks = {}) {
  return createAgentService({
    D,
    F: require('../app/briefing-forms.js'),
    authenticate: async token => {
      const uid = /^fixture-(\w+)$/.exec(token)?.[1];
      return uid ? { uid, role: tree.members?.[uid]?.role } : null;
    },
    read: async path => path.split('/').reduce((data, key) => data?.[key], tree),
    readLinked: async (collection, field, id, limit) => D.list(tree.data?.operations?.[collection])
      .filter(item => String(item[field]) === String(id)).slice(0,limit),
    take: async () => true,
    generate: async () => ({
      result: { message: 'Preparei um rascunho para revisão.', drafts: [{
        title: 'Preparar pauta de teste', notes: 'Revisar as referências antes de diagramar.', date: '2026-12-10',
        time: '14:00', priority: 'Alta', checklist: ['Confirmar pauta com a equipe']
      }] },
      usage: { inputTokens: 45, outputTokens: 85 }
    }),
    report: async () => {},
    ...hooks
  });
}

if (require.main === module) {
  const request = JSON.parse(fs.readFileSync(0, 'utf8'));
  mockService(request.tree)(request).then(
    data => process.stdout.write(JSON.stringify({ status: 200, data })),
    error => process.stdout.write(JSON.stringify({ status: error.status || 500, data: { error: error.message } }))
  );
}

module.exports = { mockService };
