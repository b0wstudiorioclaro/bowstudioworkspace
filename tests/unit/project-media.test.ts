import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mediaFields, projectUrl, readMedia } from '../../src/features/projects/media.ts';

const link = 'https://projeto.example/preview';
const materials = 'https://arquivos.example/pasta?id=123&modo=leitura#logos';
const photo = 'https://imagens.example/capa.webp';
const notes = 'Revisar conteúdo e fotos.';

for (const local of [true, false]) {
  test(`links do projeto e dos materiais independentes no modo ${local ? 'local' : 'equipe'}`, () => {
    const row = mediaFields(local, notes, link, photo, materials);
    assert.deepEqual(readMedia(row), { notes, link, materials, photo });
    assert.deepEqual(readMedia(mediaFields(local, notes, link, photo, '')), { notes, link, materials: '', photo });
    assert.deepEqual(readMedia(mediaFields(local, '', '', '', materials)), { notes: '', link: '', materials, photo: '' });
    assert.equal(mediaFields(local, '', '', '', '').description, null);
  });
}

test('projetos anteriores preservam observações, link e foto sem exigir materiais', () => {
  const expected = { link, photo, notes, materials: '' };
  assert.deepEqual(readMedia({ description: notes, project_url: link, photo_url: photo }), expected);
  assert.deepEqual(readMedia({ description: notes + '\n<!--bow-project-v1:' + JSON.stringify({ link, photo }) + '-->' }), expected);
});

test('normaliza endereços sem protocolo e ignora links inválidos isoladamente', () => {
  assert.equal(projectUrl(' arquivos.example/pasta '), 'https://arquivos.example/pasta');
  assert.throws(() => projectUrl('javascript:alert(1)'));
  assert.throws(() => projectUrl('https://user:pass@arquivos.example/pasta'));
  assert.deepEqual(readMedia({ description: notes, project_url: link, materials_url: 'inválido' }), { notes, link, materials: '', photo: '' });
  assert.equal(readMedia({ description: null, project_url: 'inválido', materials_url: materials }).materials, materials);
});
