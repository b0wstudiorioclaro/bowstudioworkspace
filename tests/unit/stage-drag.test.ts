import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dropIndex, moveItem, shiftOf, slotTop } from '../../src/features/projects/stageDrag.ts';

// Terceiro bloco mais alto, como um título quebrado em duas linhas.
const boxes = [{ top: 0, height: 50 }, { top: 58, height: 50 }, { top: 116, height: 70 }, { top: 194, height: 50 }];

test('mover etapa preserva as demais e não altera a lista original', () => {
  const list = ['a', 'b', 'c', 'd'];
  assert.deepEqual(moveItem(list, 3, 0), ['d', 'a', 'b', 'c']);
  assert.deepEqual(moveItem(list, 0, 2), ['b', 'c', 'a', 'd']);
  assert.deepEqual(list, ['a', 'b', 'c', 'd']);
});

test('bloco troca de lugar ao passar do meio do vizinho', () => {
  assert.equal(dropIndex(boxes, 0, 0), 0);
  assert.equal(dropIndex(boxes, 0, 30), 0);
  assert.equal(dropIndex(boxes, 0, 40), 1);
  assert.equal(dropIndex(boxes, 0, 200), 3);
  assert.equal(dropIndex(boxes, 3, 120), 2);
  assert.equal(dropIndex(boxes, 3, -8), 0);
});

test('vizinhos abrem espaço e a vaga respeita alturas diferentes', () => {
  assert.deepEqual([0, 1, 2, 3].map(index => shiftOf(index, 0, 2, 58)), [0, -58, -58, 0]);
  assert.deepEqual([0, 1, 2, 3].map(index => shiftOf(index, 3, 1, 58)), [0, 58, 58, 0]);
  assert.equal(slotTop(boxes, 0, 2), 136);
  assert.equal(slotTop(boxes, 3, 1), 58);
  assert.equal(slotTop(boxes, 2, 2), 116);
});
