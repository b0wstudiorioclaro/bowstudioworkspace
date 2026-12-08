const assert = require('node:assert/strict');
// Uso: npm start -- 4177 e node tests/briefing-actions.cjs (Playwright). Cobre envio, apagar respostas, excluir pela lista e sair.
const { chromium } = require('playwright');
const { build } = require('./browser-fixture.cjs');
const BASE = process.env.BOW_TEST_URL || 'http://127.0.0.1:4177';
const path = require('node:path');
process.env.BOW_ROOT ||= path.resolve(__dirname, '..');
(async () => {
  const browser = await chromium.launch(process.env.BOW_CHROME ? { executablePath: process.env.BOW_CHROME } : {});
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(([seed]) => {
    try { localStorage.setItem('bow-cookie-consent', JSON.stringify({ version: '2026-12-02', savedAt: '2026-12-02T00:00:00.000Z', analytics: false, marketing: false })); } catch (_) {}
    if (location.protocol !== 'http:') return; const r = indexedDB.open('BowStudioWorkspaceLocal', 1); r.onupgradeneeded = () => r.result.createObjectStore('workspace');
    r.onsuccess = () => { const s = r.result.transaction('workspace', 'readwrite').objectStore('workspace'); s.get('data').onsuccess = e => { if (!e.target.result) s.put(seed, 'data'); }; };
  }, [build()]);
  const errors = []; context.on('page', p => { p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text())); });
  const page = await context.newPage();
  await page.goto(BASE + '/?local=1'); await page.waitForTimeout(300); await page.reload(); await page.waitForSelector('#appShell:not([hidden])');
  const dlg = page.locator('#recordDialog');
  // 1. Enviar briefing pela página Briefings e abrir como o cliente
  await page.evaluate(() => { location.hash = 'briefings'; }); await page.waitForTimeout(300);
  await page.locator('.briefing-type').first().click();
  await dlg.locator('input[name="clientName"]').fill('Padaria Aurora');
  await dlg.getByRole('button', { name: 'Gerar link' }).click();
  await page.waitForSelector('[data-copy-source]');
  const [tab] = await Promise.all([context.waitForEvent('page'), dlg.getByRole('link', { name: 'Ver como o cliente' }).click()]);
  await tab.waitForSelector('#briefingForm', { timeout: 10000 });
  assert.match(await tab.locator('.eyebrow').innerText(), /Padaria Aurora/);
  assert.match(await tab.locator('h1').innerText(), /^Briefing de landing page$/);
  const link = await page.locator('[data-copy-source]').inputValue();
  await tab.close();
  await dlg.locator('[data-dismiss]').first().click();
  // Cliente responde
  const client = await context.newPage(); await client.goto(link); await client.waitForSelector('#briefingForm');
  await client.getByLabel('Nome da empresa ou marca').fill('Padaria Aurora');
  await client.getByLabel('O que a empresa faz e como começou').fill('Padaria artesanal no centro de Rio Claro.');
  await client.getByLabel('Responsável pelas aprovações').fill('Marta');
  await client.getByRole('button', { name: 'Continuar' }).click();
  await client.getByRole('radio', { name: 'Vender um produto ou serviço', exact: true }).check();
  await client.getByLabel('O que será oferecido na página').fill('Encomendas de bolos.');
  await client.getByRole('button', { name: 'Continuar' }).click(); await client.getByRole('button', { name: 'Continuar' }).click();
  await client.getByLabel('Seu nome').fill('Marta Lima');
  await client.getByRole('button', { name: 'Enviar respostas' }).click(); await client.waitForSelector('text=Respostas enviadas');
  // 2. Apagar respostas reabre o link
  await page.reload(); await page.waitForSelector('#appShell:not([hidden])');
  await page.waitForFunction(() => document.querySelector('.briefing-summary')?.innerText.includes('Respondido'), null, { timeout: 10000 });
  await page.getByRole('button', { name: 'Apagar respostas' }).click();
  await page.locator('#confirmDialog').getByRole('button', { name: 'Apagar respostas' }).click();
  await page.waitForFunction(() => document.querySelector('.briefing-summary')?.innerText.includes('Aguardando resposta'));
  await client.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('bow-briefing-sent:')).forEach(k => localStorage.removeItem(k)));
  await client.goto(link); await client.waitForSelector('#briefingForm');
  // 3. Excluir pela lista
  await page.evaluate(() => { location.hash = 'briefings'; }); await page.waitForTimeout(300);
  const before = await page.evaluate(() => db.briefings.length);
  await page.getByRole('button', { name: /^Excluir Landing page · Padaria Aurora/ }).click();
  await page.locator('#confirmDialog').getByRole('button', { name: 'Excluir' }).click();
  await page.waitForFunction(n => db.briefings.length === n - 1, before);
  await page.screenshot({ path: process.env.BOW_ROOT + '/artifacts/v9/correcoes-lista-briefings.png' });
  // 4. Sair do workspace pela sidebar
  await page.getByRole('button', { name: 'Sair do workspace' }).first().click();
  await page.waitForSelector('#loginScreen:not([hidden])');
  assert.equal(new URL(page.url()).search, '');
  console.log(errors.length ? errors : 'Envio, apagar respostas, excluir e sair: ok, sem erros.');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
