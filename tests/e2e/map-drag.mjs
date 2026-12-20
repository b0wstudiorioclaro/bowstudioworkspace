// Mesa livre do mapa mental: arrastar, escrever no bloco, zoom e persistência. Prévia em :4300, contexto descartável.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const base = process.env.BOW_TEST_URL || 'http://127.0.0.1:4300/';
const dir = 'artifacts/mapa-livre';
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch(process.env.BOW_CHROME ? { executablePath: process.env.BOW_CHROME } : {});
const errors = [];
async function open(options) {
  const context = await browser.newContext({ locale: 'pt-BR', ...options });
  context.setDefaultTimeout(9000);
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(base);
  await page.getByLabel('Usuário ou e-mail', { exact: true }).fill('admin');
  await page.getByLabel('Senha', { exact: true }).fill('admin');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await page.getByRole('heading', { name: /Admin/ }).first().waitFor();
  await page.goto(base + '#/mapa-mental');
  await page.getByRole('button', { name: 'Novo mapa', exact: true }).first().click();
  await page.getByLabel('Nome do mapa *', { exact: true }).fill('Lançamento');
  await page.getByRole('button', { name: 'Criar mapa', exact: true }).click();
  await page.locator('#preloader').waitFor({ state: 'detached' });
  const topic = name => page.getByRole('button', { name, exact: true });
  const input = page.getByLabel('Nome do tópico', { exact: true });
  const app = {
    context, page, topic, input,
    settle: () => page.waitForFunction(() => document.getAnimations().filter(item => item.effect?.target?.closest?.('.mind-stage')).length === 0),
    mid: async name => { const box = await topic(name).boundingBox(); return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; },
    // Distância entre blocos: não depende de onde a mesa está na tela.
    gap: async (a, b) => { await app.settle(); const p = await app.mid(a), q = await app.mid(b); return [Math.round(q.x - p.x), Math.round(q.y - p.y)]; },
    child: async (parent, name) => {
      await topic(parent).click();
      await page.getByRole('button', { name: 'Filho', exact: true }).click();
      await input.waitFor();
      await page.keyboard.type(name);
      await page.keyboard.press('Enter');
      await topic(name).waitFor();
      await app.settle();
    }
  };
  await topic('Lançamento').waitFor();
  return app;
}
const near = (actual, expected, message, limit = 3) => actual.forEach((value, i) => assert.ok(Math.abs(value - expected[i]) <= limit, `${message}: ${actual} ≠ ${expected}`));

{
  const app = await open({ viewport: { width: 1440, height: 940 } });
  const { page, topic, input } = app;

  // Escrever no próprio bloco.
  await app.child('Lançamento', 'Brainstorme');
  assert.equal(await topic('Brainstorme').evaluate(el => el === document.activeElement), true, 'foco volta ao bloco');
  await app.child('Brainstorme', 'Ideias');
  await app.child('Lançamento', 'Campanha');
  await topic('Campanha').dblclick();
  assert.equal(await input.inputValue(), 'Campanha');
  await page.keyboard.type('Campanha de verão nas redes sociais');
  await page.screenshot({ path: dir + '/escrevendo.png' });
  await page.keyboard.press('Enter');
  await topic('Campanha de verão nas redes sociais').waitFor();
  await page.keyboard.press('F2');
  await page.keyboard.type('Descartado');
  await page.keyboard.press('Escape');
  assert.equal(await topic('Descartado').count(), 0, 'Esc descarta');
  await topic('Campanha de verão nas redes sociais').dblclick();
  await page.keyboard.type('Redes');
  await page.locator('.mind-viewport').click({ position: { x: 20, y: 20 } });
  await topic('Redes').waitFor(); // clicar fora salva
  await page.getByRole('button', { name: 'Filho', exact: true }).click();
  await input.waitFor();
  await page.keyboard.press('Escape');
  await page.getByText('4 tópicos').waitFor(); // bloco sem nome não é criado

  // "+" só nos lados livres, ao passar o mouse; o bloco nasce daquele lado.
  const plus = (side, name) => page.getByRole('button', { name: 'Adicionar tópico ' + side + ' de ' + name, exact: true });
  assert.equal(await plus('à direita', 'Lançamento').count(), 0, 'lado ligado não tem +');
  const alpha = locator => locator.evaluate(el => getComputedStyle(el).opacity);
  await page.mouse.move(5, 5);
  await app.settle();
  assert.equal(await alpha(plus('acima', 'Lançamento')), '0');
  await topic('Lançamento').hover();
  await app.settle();
  assert.equal(await alpha(plus('acima', 'Lançamento')), '1');
  await page.screenshot({ path: dir + '/mais.png' });
  for (const [side, axis, sign] of [['acima', 1, -1], ['abaixo', 1, 1], ['à esquerda', 0, -1]]) {
    await topic('Lançamento').hover();
    const spot = await plus(side, 'Lançamento').boundingBox();
    await page.mouse.move(spot.x + 15, spot.y + 15, { steps: 6 });
    await app.settle();
    await page.mouse.dblclick(spot.x + 15, spot.y + 15); // clique duplo por engano não perde o bloco
    await input.waitFor();
    await page.keyboard.type('Novo tópico com nome bem comprido');
    await page.keyboard.press('Enter');
    await topic('Novo tópico com nome bem comprido').waitFor();
    const way = await app.gap('Lançamento', 'Novo tópico com nome bem comprido');
    assert.ok(way[axis] * sign > 60, side + ': ' + way);
    assert.equal(await plus(side, 'Lançamento').count(), 0);
    await page.getByRole('button', { name: 'Excluir tópico', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Excluir', exact: true }).click();
    await topic('Novo tópico com nome bem comprido').waitFor({ state: 'detached' });
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
  }

  // Arrastar leva o ramo e não mexe no resto.
  await app.settle();
  const before = await app.gap('Lançamento', 'Brainstorme');
  const kid = await app.gap('Brainstorme', 'Ideias');
  const start = await app.mid('Brainstorme');
  const fixed = await app.mid('Lançamento');
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 60, start.y - 80, { steps: 6 });
  await page.mouse.move(start.x + 120, start.y - 150, { steps: 6 });
  near(Object.values(await app.mid('Brainstorme')), [start.x + 120, start.y - 150], 'bloco acompanha o cursor');
  await page.screenshot({ path: dir + '/arrastando.png' });
  await page.mouse.up();
  near(Object.values(await app.mid('Lançamento')), [fixed.x, fixed.y], 'raiz parada');
  near(await app.gap('Lançamento', 'Brainstorme'), [before[0] + 120, before[1] - 150], 'fica onde soltou');
  near(await app.gap('Brainstorme', 'Ideias'), kid, 'ramo vai junto');
  await page.waitForTimeout(700);
  near(await app.gap('Lançamento', 'Brainstorme'), [before[0] + 120, before[1] - 150], 'não volta depois de gravar');

  // Esc cancela o arraste.
  const held = await app.gap('Lançamento', 'Redes');
  const redes = await app.mid('Redes');
  await page.mouse.move(redes.x, redes.y);
  await page.mouse.down();
  await page.mouse.move(redes.x - 200, redes.y + 60, { steps: 6 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  near(await app.gap('Lançamento', 'Redes'), held, 'Esc cancela');

  // Para o outro lado da raiz.
  await page.mouse.move(redes.x, redes.y);
  await page.mouse.down();
  await page.mouse.move(fixed.x - 260, fixed.y + 90, { steps: 12 });
  await page.mouse.up();
  const left = await app.gap('Lançamento', 'Redes');
  assert.ok(left[0] < -200);
  await app.child('Redes', 'Instagram');
  assert.ok((await app.gap('Redes', 'Instagram'))[0] < 0, 'filho cresce para a esquerda');

  // Teclado.
  await topic('Ideias').focus();
  const keys = await app.gap('Brainstorme', 'Ideias');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+ArrowRight');
  near(await app.gap('Brainstorme', 'Ideias'), [keys[0] + 20, keys[1] + 40], 'Shift + setas');

  // Zoom no cursor, arraste com zoom e navegação pelo fundo.
  const zoomAt = await app.mid('Lançamento');
  await page.mouse.move(zoomAt.x, zoomAt.y);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, 60);
  await page.keyboard.up('Control');
  await page.waitForFunction(() => document.querySelector('[title="Restaurar zoom"]').textContent !== '100%');
  near(Object.values(await app.mid('Lançamento')), [zoomAt.x, zoomAt.y], 'zoom no cursor');
  const b = await app.mid('Brainstorme');
  await page.mouse.move(b.x, b.y);
  await page.mouse.down();
  await page.mouse.move(b.x + 50, b.y + 70, { steps: 5 });
  await page.mouse.up();
  near(Object.values(await app.mid('Brainstorme')), [b.x + 50, b.y + 70], 'arraste respeita o zoom');
  const stage = await page.locator('.mind-viewport').boundingBox();
  const pan = await app.mid('Lançamento');
  await page.mouse.move(stage.x + 30, stage.y + 30);
  await page.mouse.down();
  await page.mouse.move(stage.x + 90, stage.y + 60, { steps: 5 });
  await page.mouse.up();
  near(Object.values(await app.mid('Lançamento')), [pan.x + 60, pan.y + 30], 'fundo navega');

  // Persistência, exportação e modo aula.
  await page.getByTitle('Restaurar zoom').click();
  const names = ['Brainstorme', 'Ideias', 'Redes', 'Instagram'];
  const saved = [];
  for (const name of names) saved.push(await app.gap('Lançamento', name));
  await page.waitForTimeout(1200); // gravação adiada do banco local
  await page.reload();
  await topic('Instagram').waitFor();
  for (const [i, name] of names.entries()) near(await app.gap('Lançamento', name), saved[i], 'persistiu ' + name);
  await page.getByRole('button', { name: 'Exportar', exact: true }).click();
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Imagem do mapa (PNG)' }).click()]);
  await file.saveAs(dir + '/mapa.png');
  await page.getByRole('button', { name: 'Modo aula', exact: true }).click();
  await page.keyboard.press('ArrowRight');
  await page.getByText('2 de 5').waitFor();
  await page.keyboard.press('Escape');
  await app.settle();
  await page.screenshot({ path: dir + '/final.png' });
  await page.getByRole('link', { name: 'Meus mapas' }).click();
  await page.getByRole('link', { name: /Lançamento/ }).waitFor();
  await page.screenshot({ path: dir + '/lista.png' });
  await app.context.close();
  console.log('✔ escrever no bloco, arrastar, teclado, zoom, persistência e exportação');
}
{
  const app = await open({ viewport: { width: 390, height: 812 }, hasTouch: true, isMobile: true });
  const { page } = app;
  await app.child('Lançamento', 'Brainstorme');
  await page.locator('.mind-stage').scrollIntoViewIfNeeded();
  const cdp = await app.context.newCDPSession(page);
  const touch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  const at = await app.mid('Brainstorme'), before = await app.gap('Lançamento', 'Brainstorme');
  await touch('touchStart', [at.x, at.y]);
  for (let i = 1; i <= 8; i++) { await touch('touchMove', [at.x - i * 8, at.y + i * 9]); await page.waitForTimeout(16); }
  await page.screenshot({ path: dir + '/toque.png' });
  await touch('touchEnd');
  near(await app.gap('Lançamento', 'Brainstorme'), [before[0] - 64, before[1] + 72], 'toque arrasta');
  const box = await page.locator('.mind-viewport').boundingBox(), y = box.y + 40;
  await touch('touchStart', [150, y], [250, y]);
  for (let i = 1; i <= 6; i++) { await touch('touchMove', [150 + i * 5, y], [250 - i * 5, y]); await page.waitForTimeout(16); }
  await touch('touchEnd');
  assert.ok(parseInt(await page.getByTitle('Restaurar zoom').innerText()) < 60, 'pinça afasta');
  await app.context.close();
  console.log('✔ toque e pinça');
}
await browser.close();
assert.deepEqual(errors, []);
console.log('Mesa do mapa: tudo certo, sem erros no console.');
