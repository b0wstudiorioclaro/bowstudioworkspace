import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categoryTone, inferProjectCategory } from '../../src/features/projects/categories.ts';

test('categoria do projeto vem do nome antigo ou do nome do projeto', () => {
  assert.equal(inferProjectCategory('Landing Page'), 'Landing page');
  assert.equal(inferProjectCategory('identidade'), 'Identidade visual');
  assert.equal(inferProjectCategory('LP Black Friday'), 'Landing page');
  assert.equal(inferProjectCategory('Site institucional Flash'), 'Website institucional');
  assert.equal(inferProjectCategory('Gestão de tráfego'), 'Tráfego pago');
  assert.equal(inferProjectCategory('Vídeos para reels'), 'Social media');
  assert.equal(inferProjectCategory('Casa Vértice'), null);
  assert.equal(inferProjectCategory(''), null);
});

test('cada categoria padrão tem a cor do serviço', () => {
  assert.equal(categoryTone('Social media'), 'pink');
  assert.equal(categoryTone('Outro'), null);
});
