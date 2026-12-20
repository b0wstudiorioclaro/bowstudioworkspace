import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contractStage, signatureDeadline, validSigner } from '../../src/utils/domain.ts';
import { branch, center, freeSides, freeSpot, layoutTree, offsetFrom, wire } from '../../src/features/maps/layout.ts';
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

test('posição livre leva o ramo, não mexe nos vizinhos e tópico novo não cai sobre outro bloco', () => {
  const topic = (id: string, parent_id: string | null, at: Partial<MindNode> = {}): MindNode => ({
    id, parent_id, title: id, map_id: 'root', organization_id: 'org', created_at: '', color: 'blue', note: '', ...at
  });
  const find = (nodes: MindNode[], id: string) => layoutTree(nodes).items.find(item => item.node.id === id)!;
  const nodes = [topic('root', null), topic('site', 'root'), topic('home', 'site'), topic('marca', 'root')];
  const tree = layoutTree(nodes);
  assert.deepEqual([...branch(tree, 'site')], ['site', 'home']);
  assert.deepEqual(center(tree.items[0]), { x: 0, y: 0 });

  // Solto à esquerda: fica onde foi solto e o filho passa a crescer para a esquerda.
  const offset = offsetFrom(find(nodes, 'root'), { x: -300, y: 40 });
  assert.deepEqual(offset, { offset_x: -300, offset_y: 40 });
  const moved = nodes.map(node => node.id === 'site' ? { ...node, ...offset } : node);
  assert.deepEqual(center(find(moved, 'site')), { x: -300, y: 40 });
  assert.ok(find(moved, 'home').x + find(moved, 'home').width < find(moved, 'site').x);
  const bounds = layoutTree(moved);
  assert.ok(bounds.items.every(item => item.x > bounds.x && item.x + item.width < bounds.x + bounds.width));

  // Com espaço, o automático basta; sobre um bloco posicionado, procura uma vaga.
  assert.equal(freeSpot([topic('root', null)], topic('novo', 'root')), null);
  const busy = [topic('root', null), topic('site', 'root', { offset_x: 170, offset_y: 10 })];
  const spot = freeSpot(busy, topic('novo', 'root'));
  assert.ok(spot);
  const after = layoutTree([...busy, topic('novo', 'root', spot)]).items;
  const [, a, b] = after;
  assert.ok(a.y + a.height <= b.y || b.y + b.height <= a.y || a.x + a.width <= b.x || b.x + b.width <= a.x);

  // Lados livres e tópico novo no lado escolhido.
  assert.deepEqual([...freeSides(tree).get('root')!], ['top', 'bottom', 'left']);
  assert.deepEqual([...freeSides(tree).get('site')!], ['top', 'bottom']);
  for (const side of ['top', 'bottom', 'left'] as const) {
    const at = freeSpot(nodes, topic('novo', 'root'), undefined, side);
    const added = layoutTree([...nodes, topic('novo', 'root', at!)]);
    assert.ok(!freeSides(added).get('root')!.has(side), side);
  }

  const box = (x: number, y: number) => ({ x, y, width: 100, height: 40 });
  assert.match(wire(box(0, 0), box(200, 0)), /^M100 20 .* 200 20$/);
  assert.match(wire(box(0, 0), box(-200, 0)), /^M0 20 .* -100 20$/);
  assert.match(wire(box(0, 0), box(0, 200)), /^M50 40 .* 50 200$/);
});
