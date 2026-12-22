import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanLinks, mediaFields, projectUrl, readMedia } from '../../src/features/projects/media.ts';

const link = 'https://projeto.example/preview';
const materials = 'https://arquivos.example/pasta?id=123&modo=leitura#logos';
const photo = 'https://imagens.example/capa.webp';
const notes = 'Revisar conteúdo e fotos.';
const figma = 'https://www.figma.com/design/abc/Brandbook';
const preview = 'https://teste.example/home';
const one = [{ kind: 'materiais' as const, label: '', url: materials }];

// No modo local a coluna "links" volta do banco como lista (coluna JSON); simulamos isso aqui.
const roundTrip = (row: ReturnType<typeof mediaFields>) => readMedia({ ...row, links: 'links' in row ? row.links : undefined });

for (const local of [true, false]) {
  test(`links do projeto e dos materiais independentes no modo ${local ? 'local' : 'equipe'}`, () => {
    assert.deepEqual(roundTrip(mediaFields(local, notes, link, photo, one)), { notes, link, materials, links: one, photo });
    assert.deepEqual(roundTrip(mediaFields(local, notes, link, photo, [])), { notes, link, materials: '', links: [], photo });
    assert.deepEqual(roundTrip(mediaFields(local, '', '', '', one)), { notes: '', link: '', materials, links: one, photo: '' });
    assert.equal(mediaFields(local, '', '', '', []).description, null);
  });

  test(`vários links de materiais e de visualização no modo ${local ? 'local' : 'equipe'}`, () => {
    const links = [
      { kind: 'materiais' as const, label: 'Pasta do Drive', url: materials },
      { kind: 'materiais' as const, label: 'Brandbook', url: figma },
      { kind: 'visualizacao' as const, label: 'Site em teste', url: preview }
    ];
    const media = roundTrip(mediaFields(local, notes, link, photo, links));
    assert.deepEqual(media.links, links);
    assert.equal(media.materials, materials);
    assert.equal(media.notes, notes);
  });
}

test('projetos anteriores preservam observações, link e foto sem exigir materiais', () => {
  const expected = { link, photo, notes, materials: '', links: [] };
  assert.deepEqual(readMedia({ description: notes, project_url: link, photo_url: photo }), expected);
  assert.deepEqual(readMedia({ description: notes + '\n<!--bow-project-v1:' + JSON.stringify({ link, photo }) + '-->' }), expected);
});

test('o link de materiais único dos projetos anteriores vira o primeiro da lista', () => {
  assert.deepEqual(readMedia({ description: notes + '\n<!--bow-project-v1:' + JSON.stringify({ link, photo, materials }) + '-->' }).links, one);
  assert.deepEqual(readMedia({ description: null, materials_url: materials }).links, one);
  // Sem duplicar quando o campo antigo e a lista nova têm o mesmo endereço.
  assert.deepEqual(readMedia({ description: null, materials_url: materials, links: one }).links, one);
});

test('descarta links inválidos, tipos desconhecidos e repetidos', () => {
  assert.deepEqual(cleanLinks([
    { kind: 'materiais', label: ' Pasta ', url: 'arquivos.example/pasta' },
    { kind: 'materiais', label: 'Repetido', url: 'https://arquivos.example/pasta' },
    { kind: 'visualizacao', label: '', url: 'javascript:alert(1)' },
    { kind: 'toString', label: '', url: preview },
    null, 'texto'
  ]), [{ kind: 'materiais', label: 'Pasta', url: 'https://arquivos.example/pasta' }]);
  assert.deepEqual(cleanLinks('não é json'), []);
});

test('normaliza endereços sem protocolo e ignora links inválidos isoladamente', () => {
  assert.equal(projectUrl(' arquivos.example/pasta '), 'https://arquivos.example/pasta');
  assert.throws(() => projectUrl('javascript:alert(1)'));
  assert.throws(() => projectUrl('https://user:pass@arquivos.example/pasta'));
  assert.deepEqual(readMedia({ description: notes, project_url: link, materials_url: 'inválido' }), { notes, link, materials: '', links: [], photo: '' });
  assert.equal(readMedia({ description: null, project_url: 'inválido', materials_url: materials }).materials, materials);
});
