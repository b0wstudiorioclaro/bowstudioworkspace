'use strict';
// Uso: npm start -- 4177 em outro terminal e, com o Playwright disponível, node tests/briefing-flow.cjs.
// Fluxo completo do briefing no workspace local, com dados fictícios.
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { build } = require('./browser-fixture.cjs');

const ROOT = path.resolve(__dirname, '..');
const BASE = process.env.BOW_TEST_URL || 'http://127.0.0.1:4177';
const OUT = path.join(ROOT, 'artifacts', 'briefing-fluxo');
fs.mkdirSync(OUT, { recursive: true });
const shot = (page, name) => page.screenshot({ path: path.join(OUT, `${name}.png`) });

(async () => {
  const browser = await chromium.launch(process.env.BOW_CHROME ? { executablePath: process.env.BOW_CHROME } : {});
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', permissions: ['clipboard-read', 'clipboard-write'] });
  const data = build();
  await context.addInitScript(([seed]) => {
    try { localStorage.setItem('bow-cookie-consent', JSON.stringify({ version: '2026-12-02', savedAt: '2026-12-02T00:00:00.000Z', analytics: false, marketing: false })); } catch (_) {}
    const request = indexedDB.open('BowStudioWorkspaceLocal', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('workspace');
    request.onsuccess = () => {
      const tx = request.result.transaction('workspace', 'readwrite');
      const store = tx.objectStore('workspace');
      store.get('data').onsuccess = event => { if (!event.target.result) store.put(seed, 'data'); };
    };
  }, [data]);
  const errors = [];
  const watch = page => {
    page.on('console', message => { if (message.type() === 'error') errors.push(`${page.url()} ${message.text()}`); });
    page.on('pageerror', error => errors.push(`pageerror ${error.message}`));
  };
  const page = await context.newPage();
  watch(page);
  await page.goto(`${BASE}/?local=1`);
  await page.waitForTimeout(500);
  await page.reload();
  await page.waitForSelector('#appShell:not([hidden])');

  // 1. Cliente → Enviar briefing (Landing page + Social media)
  await page.evaluate(() => { location.hash = 'clients/64'; });
  await page.getByRole('button', { name: 'Enviar briefing' }).first().click();
  const dialog = page.locator('#recordDialog');
  await dialog.getByRole('checkbox', { name: 'Landing page' }).check();
  await dialog.getByRole('checkbox', { name: 'Social media' }).check();
  assert.equal(await dialog.locator('select[name="clientId"]').inputValue(), '64');
  await shot(page, '01-novo-briefing');
  await dialog.getByRole('button', { name: 'Gerar link' }).click();
  await page.waitForSelector('#recordDialog[open] [data-copy-source]');
  const link = await page.locator('[data-copy-source]').inputValue();
  assert.match(link, /briefing\.html\?t=[\w-]{20,40}&local=1$/);
  await dialog.getByRole('button', { name: 'Copiar link' }).click();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), link);
  await shot(page, '02-enviar-link');
  await dialog.locator('[data-dismiss]').first().click();
  await page.waitForSelector('#pageTitle');
  assert.match(await page.locator('.briefing-summary').innerText(), /Aguardando resposta/);
  await shot(page, '03-aguardando');

  // 2. Cliente responde pelo link público (celular)
  const phone = await context.newPage();
  watch(phone);
  await phone.setViewportSize({ width: 390, height: 844 });
  await phone.goto(link);
  await phone.waitForSelector('#briefingForm');
  await shot(phone, '04-publico-inicio');
  await phone.getByRole('button', { name: 'Continuar' }).click();
  assert.match(await phone.locator('#formError').innerText(), /obrigat/);
  await phone.getByLabel('Nome da empresa ou marca').fill('Clínica Norte');
  await phone.getByLabel('O que a empresa faz e como começou').fill('Clínica odontológica familiar em Rio Claro, aberta em 2015.');
  await phone.getByLabel('Responsável pelas aprovações').fill('Dra. Paula');
  await phone.getByRole('button', { name: 'Continuar' }).click();
  await phone.getByRole('radio', { name: 'Captar contatos (leads)', exact: true }).check();
  await phone.getByLabel('O que será oferecido na página').fill('Avaliação gratuita para implante dentário.');
  await phone.getByRole('checkbox', { name: 'Depoimentos', exact: true }).check();
  await phone.getByRole('checkbox', { name: 'Botão de WhatsApp', exact: true }).check();
  await shot(phone, '05-publico-landing');
  // Rascunho salvo: recarregar mantém respostas e etapa
  await phone.waitForTimeout(600);
  await phone.reload();
  await phone.waitForSelector('#briefingForm');
  assert.equal(await phone.getByLabel('O que será oferecido na página').inputValue(), 'Avaliação gratuita para implante dentário.');
  await phone.getByRole('button', { name: 'Continuar' }).click();
  await phone.getByRole('checkbox', { name: 'Instagram', exact: true }).check();
  await phone.getByRole('checkbox', { name: 'Reels', exact: true }).check();
  await phone.getByRole('button', { name: 'Continuar' }).click();
  await phone.getByRole('button', { name: 'Continuar' }).click();
  await phone.getByLabel('Seu nome').fill('Paula Ribeiro');
  await shot(phone, '06-publico-revisao');
  await phone.getByRole('button', { name: 'Enviar respostas' }).click();
  await phone.waitForSelector('text=Respostas enviadas!');
  await shot(phone, '07-publico-enviado');
  await phone.reload();
  await phone.waitForSelector('text=Briefing já enviado');

  // 3. Equipe vê as respostas, cria demandas iniciais e projeto
  await page.evaluate(() => location.reload());
  await page.waitForSelector('#appShell:not([hidden])');
  await page.waitForFunction(() => document.querySelector('.briefing-summary')?.innerText.includes('Respondido'), null, { timeout: 10000 });
  const answers = await page.locator('.briefing-answers').innerText();
  assert.match(answers, /Avaliação gratuita para implante dentário/);
  assert.match(answers, /Depoimentos/);
  await shot(page, '08-respostas');
  await page.getByRole('button', { name: 'Criar demandas iniciais' }).click();
  await page.locator('#confirmDialog').getByRole('button', { name: 'Criar demandas' }).click();
  await page.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('demandas criadas'));
  await page.getByRole('button', { name: 'Criar projeto' }).click();
  await page.locator('#confirmDialog').getByRole('button', { name: 'Criar projeto' }).click();
  await page.waitForFunction(() => location.hash.startsWith('#projects/'));
  await shot(page, '09-projeto');
  const state = await page.evaluate(() => ({
    demands: db.services.filter(item => item.briefingId).map(item => [item.title, item.clientId, item.date]),
    project: db.projects.find(item => item.briefingId),
    briefing: db.briefings[0]
  }));
  assert.equal(state.demands.length, 5);
  assert.ok(state.demands.every(([, clientId]) => String(clientId) === '64'));
  assert.equal(String(state.project.clientId), '64');
  assert.equal(String(state.briefing.projectId), String(state.project.id));
  assert.ok(state.briefing.respondedAt);

  // 4. Lista, notificações e agentes
  await page.evaluate(() => { location.hash = 'briefings'; });
  await page.waitForTimeout(400);
  await shot(page, '10-lista');
  await page.getByRole('button', { name: 'Agentes' }).first().click();
  await page.waitForSelector('#recordDialog[open]');
  await shot(page, '11-agentes');
  await page.locator('#recordDialog [data-dismiss]').first().click();
  // Agente de briefing com o backend simulado no navegador
  const sent = await page.evaluate(() => { window.__asked = []; BowStore.agentsAvailable = async () => true; BowStore.askAgent = async body => { window.__asked.push(body); return { message: 'Resumo do briefing com lacunas.', clientId: '64', projectId: '', briefingId: String(db.briefings[0].id), drafts: [{ title: 'Definir oferta da LP', notes: 'Alinhar avaliação gratuita.', date: '', time: '', priority: 'Alta', checklist: ['Validar com a clínica'] }] }; }; return db.briefings[0].id; });
  await page.evaluate(id => { location.hash = 'briefings/' + id; }, sent);
  await page.getByRole('button', { name: 'Analisar com IA' }).click();
  await page.waitForSelector('#recordDialog[open] [data-agent-form]');
  assert.equal(await page.locator('[data-agent-form] select[name=agent]').inputValue(), 'briefing');
  await page.getByRole('button', { name: 'Enviar mensagem' }).click();
  await page.waitForSelector('text=Resumo do briefing com lacunas.');
  const asked = await page.evaluate(() => window.__asked[0]);
  assert.equal(asked.agent, 'briefing');
  assert.equal(String(asked.context.briefingId), String(sent));
  await shot(page, '12-agente-briefing');
  await page.locator('#recordDialog').getByRole('button', { name: 'Criar demandas', exact: true }).click();
  await page.locator('#confirmDialog').getByRole('button', { name: 'Confirmar criação' }).click();
  await page.waitForFunction(() => db.services.some(item => item.title === 'Definir oferta da LP'));
  const created = await page.evaluate(() => db.services.find(item => item.title === 'Definir oferta da LP'));
  assert.equal(String(created.clientId), '64');
  assert.equal(String(created.briefingId), String(sent));
  await page.locator('#recordDialog [data-dismiss]').first().click();

  // 5. Exclusão com confirmação desfaz o link e preserva demandas e projeto
  await page.evaluate(id => { location.hash = `briefings/${id}`; }, state.briefing.id);
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Excluir' }).click();
  await page.locator('#confirmDialog').getByRole('button', { name: 'Excluir' }).click();
  await page.waitForFunction(() => location.hash === '#briefings');
  const after = await page.evaluate(() => ({ briefings: db.briefings.length, linked: db.services.filter(item => item.briefingId).length, demands: db.services.length, projects: db.projects.length }));
  assert.deepEqual([after.briefings, after.linked], [0, 0]);
  assert.ok(after.projects >= 2);
  await phone.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('bow-briefing-sent:')).forEach(key => localStorage.removeItem(key)));
  await phone.goto(link);
  await phone.waitForSelector('text=Briefing não encontrado');

  await browser.close();
  console.log(errors.length ? `Erros de console:\n${errors.join('\n')}` : 'Fluxo completo sem erros de console.');
})().catch(error => { console.error(error); process.exit(1); });
