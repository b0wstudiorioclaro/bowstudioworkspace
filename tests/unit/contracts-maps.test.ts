import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contractStage, signatureDeadline, validSigner } from '../../src/utils/domain.ts';
import { layoutTree } from '../../src/features/maps/layout.ts';
import type { MindNode } from '../../src/types/index.ts';

test('validade do link, situação do documento e aceite explícito', () => {
  const now = new Date('2026-12-19T12:00:00.000Z');
  assert.equal(signatureDeadline(null, now), '2027-01-02T12:00:00.000Z');
  assert.equal(signatureDeadline('2026-12-19', now), '2026-12-20T03:00:00.000Z');
  assert.equal(contractStage({ contract_status: 'enviado', link_until: now.toISOString(), expires_at: null }, now), 'expirado');
  assert.equal(contractStage({ contract_status: 'pendente', link_until: null, expires_at: null }, now), 'rascunho');
  assert.equal(contractStage({ contract_status: 'assinado', link_until: null, expires_at: '2026-12-23' }, now), 'vencendo');
  assert.ok(validSigner('Clara Silva', 'clara@studio.test', true));
  assert.ok(!validSigner('Clara Silva', 'clara@studio.test', false));
  assert.ok(!validSigner('Clara Silva', 'clara@', true));
  assert.ok(!validSigner('   ', 'clara@studio.test', true));
});

test('ramos preservam ordem, não se sobrepõem e recolher mantém os dados de origem', () => {
  const topic = (id: string, parent_id: string | null, title = id): MindNode => ({
    id, parent_id, title, map_id: 'root', organization_id: 'org', created_at: '', color: 'blue', note: ''
  });
  const nodes = [topic('root', null), topic('site', 'root'), topic('marca', 'root'), topic('home', 'site'),
    topic('loja', 'site', 'Título de um tópico longo com mais de uma linha'), topic('paleta', 'marca')];
  const { items, links } = layoutTree(nodes);
  assert.deepEqual(items.map(i => i.node.id), ['root', 'site', 'home', 'loja', 'marca', 'paleta']);
  assert.equal(links.length, 5);
  items.forEach((a, index) => items.slice(index + 1).forEach(b => {
    assert.ok(a.x + a.width <= b.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
  }));
  const folded = layoutTree(nodes, new Set(['site']));
  assert.equal(folded.items.length, 4);
  assert.equal(folded.items[1].children, 2);
  assert.equal(nodes.length, 6);
});
