// Arraste das etapas do escopo. Prévia da build local em :4300, contexto descartável.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const base = process.env.BOW_TEST_URL || 'http://127.0.0.1:4300/';
const dir = 'artifacts/escopo-arrastar';
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch(process.env.BOW_CHROME ? { executablePath: process.env.BOW_CHROME } : {});
const errors = [];
const START = ['Reunião de briefing', 'Reunião de arquitetura de informação', 'Primeiro protótipo', 'Desenvolvimento', 'Ajustes finos', 'Entrega'];

async function open(options) {
  const context = await browser.newContext({ locale: 'pt-BR', ...options });
  context.setDefaultTimeout(9000);
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(base);
  await page.getByPlaceholder('Seu usuário ou e-mail').fill('admin');
  await page.getByLabel('Senha', { exact: true }).fill('admin');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await page.getByRole('heading', { name: /Admin/ }).first().waitFor();
  await page.goto(base + '#/projetos');
  await page.getByRole('button', { name: 'Novo projeto', exact: true }).click();
  const rows = page.locator('#project-form ol > li');
  await rows.last().scrollIntoViewIfNeeded();
  await page.locator('#preloader').waitFor({ state: 'detached' });
  return {
    context, page, rows,
    names: () => rows.locator('label span.font-medium').allTextContents(),
    numbers: () => rows.locator('label span.tabular-nums').allTextContents(),
    checked: () => rows.locator('input').evaluateAll(list => list.filter(item => item.checked).length),
    row: name => rows.filter({ hasText: name }),
    settle: () => page.waitForFunction(() => document.getAnimations().filter(item => item.effect?.target?.closest?.('#project-form ol')).length === 0)
  };
}

// Mouse: segura pelo texto, flutua sobre os outros, vizinhos abrem espaço e o bloco encaixa ao soltar.
{
  const app = await open({ viewport: { width: 1440, height: 940 } });
  const { page } = app;
  assert.deepEqual(await app.names(), START);
  const from = await app.row('Entrega').locator('span.font-medium').boundingBox();
  const target = await app.row('Reunião de arquitetura').boundingBox();
  const x = from.x + 20, y = from.y + from.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 40, { steps: 4 });
  await page.mouse.move(x, target.y + 12, { steps: 12 });
  await app.settle();
  const lifted = page.locator('li[data-lifted]');
  assert.equal(await lifted.count(), 1);
  const box = await lifted.boundingBox();
  assert.ok(Math.abs(box.y + box.height / 2 - (target.y + 12)) < 8, 'bloco acompanha o cursor');
  assert.ok((await app.row('Reunião de arquitetura').boundingBox()).y > target.y + 40, 'vizinho abriu espaço');
  assert.equal(await page.evaluate(([px, py]) => !!document.elementFromPoint(px, py)?.closest('li[data-lifted]'), [x, target.y + 12]), true, 'bloco fica por cima');
  assert.deepEqual(await app.numbers(), ['1', '3', '4', '5', '6', '2'], 'números acompanham a vaga');
  await page.screenshot({ path: dir + '/mouse-arrastando.png' });
  await page.mouse.up();
  await app.settle();
  const moved = [START[0], 'Entrega', ...START.slice(1, 5)];
  assert.deepEqual(await app.names(), moved);
  assert.equal(await app.checked(), 6, 'soltar não desmarca');
  assert.equal(await page.locator('#project-form ol > li[style*="translate"]').count(), 0);

  // Clique simples continua marcando e desmarcando.
  await app.row('Ajustes finos').locator('span.font-medium').click();
  assert.equal(await app.checked(), 5);
  await app.row('Ajustes finos').locator('span.font-medium').click();
  assert.equal(await app.checked(), 6);

  // Esc cancela o arraste sem fechar o formulário, mudar a ordem ou desmarcar.
  const grab = await app.row('Entrega').locator('span.font-medium').boundingBox();
  await page.mouse.move(grab.x + 10, grab.y + 8);
  await page.mouse.down();
  await page.mouse.move(grab.x + 10, grab.y + 160, { steps: 8 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await app.settle();
  assert.deepEqual(await app.names(), moved);
  assert.equal(await app.checked(), 6);
  assert.equal(await page.getByRole('dialog').isVisible(), true);

  // Teclado: move e mantém o foco na alça, nos dois sentidos.
  const handle = page.getByRole('button', { name: 'Mover Entrega', exact: true });
  await handle.focus();
  await page.keyboard.press('ArrowUp');
  assert.equal((await app.names())[0], 'Entrega');
  assert.equal(await handle.evaluate(element => element === document.activeElement), true);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  const final = [START[0], START[1], 'Entrega', ...START.slice(2, 5)];
  assert.deepEqual(await app.names(), final);
  assert.equal(await handle.evaluate(element => element === document.activeElement), true);

  // A ordem persiste depois de salvar e recarregar.
  await page.getByLabel('Nome do projeto', { exact: true }).fill('Teste de arraste');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await page.getByText('Projeto cadastrado').waitFor();
  await page.waitForTimeout(800); // gravação adiada do banco local
  await page.reload();
  await page.getByRole('button', { name: 'Editar Teste de arraste', exact: true }).click();
  assert.deepEqual(await app.names(), final);
  await app.context.close();
  console.log('✔ mouse, clique, Esc, teclado e persistência');
}

// Toque: segurar arrasta; deslizar sem segurar continua rolando; a alça arrasta na hora.
{
  const app = await open({ viewport: { width: 390, height: 812 }, hasTouch: true, isMobile: true });
  const { page } = app;
  const cdp = await app.context.newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const swipe = async (x, y1, y2) => { for (let i = 1; i <= 10; i++) { await touch('touchMove', x, y1 + (y2 - y1) * i / 10); await page.waitForTimeout(16); } };
  const middle = async name => { const box = await app.row(name).locator('span.font-medium').boundingBox(); return { x: box.x + 15, y: box.y + box.height / 2 }; };
  const scroll = () => page.locator('dialog[open] .overflow-y-auto').evaluate(element => element.scrollTop);

  let a = await middle('Desenvolvimento'), b = await middle('Reunião de briefing');
  await touch('touchStart', a.x, a.y);
  await page.locator('li[data-lifted]').waitFor();
  await swipe(a.x, a.y, b.y - 10);
  await page.screenshot({ path: dir + '/toque-arrastando.png' });
  await touch('touchEnd');
  await app.settle();
  const held = ['Desenvolvimento', START[0], START[1], START[2], START[4], START[5]];
  assert.deepEqual(await app.names(), held);
  assert.equal(await app.checked(), 6);

  const before = await scroll();
  a = await middle('Primeiro protótipo');
  await touch('touchStart', a.x, a.y);
  await swipe(a.x, a.y, a.y + 160);
  await touch('touchEnd');
  assert.ok(await scroll() < before, 'deslizar rola o formulário');
  assert.deepEqual(await app.names(), held);

  await app.rows.last().scrollIntoViewIfNeeded();
  await page.waitForTimeout(300); // fim da inércia da rolagem
  const handle = await page.getByRole('button', { name: 'Mover Entrega', exact: true }).boundingBox();
  b = await middle('Ajustes finos');
  await touch('touchStart', handle.x + 22, handle.y + 24);
  await swipe(handle.x + 22, handle.y + 24, b.y - 6);
  await touch('touchEnd');
  await app.settle();
  assert.deepEqual((await app.names()).slice(-2), ['Entrega', 'Ajustes finos']);
  await app.context.close();
  console.log('✔ toque: segurar, rolar e alça');
}

// Movimento reduzido: funciona sem animação de encaixe.
{
  const app = await open({ viewport: { width: 1024, height: 900 }, reducedMotion: 'reduce' });
  await app.page.getByRole('button', { name: 'Mover Entrega', exact: true }).press('ArrowUp');
  assert.equal((await app.names())[4], 'Entrega');
  await app.context.close();
  console.log('✔ movimento reduzido');
}

await browser.close();
assert.deepEqual(errors, []);
console.log('Arraste das etapas: tudo certo, sem erros no console.');
