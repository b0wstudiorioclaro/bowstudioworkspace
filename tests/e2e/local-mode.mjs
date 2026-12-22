// Fluxo completo no modo local (SQLite no navegador). Uso: npm run build && npx vite preview --port 4300, depois node tests/e2e/local-mode.mjs
// Requer o Playwright (npx playwright install chromium) ou BOW_CHROME apontando para um Chromium.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE = process.env.BOW_TEST_URL || 'http://127.0.0.1:4300/';
const OUT = 'artifacts/v2';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(process.env.BOW_CHROME ? { executablePath: process.env.BOW_CHROME } : {});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'pt-BR' });
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
const shot = name => page.screenshot({ path: `${OUT}/${name}.png` });
const step = async (name, fn) => { try { await fn(); } catch (error) { await shot('falha').catch(() => {}); console.log('erros de console:', errors); throw error; } console.log(`✔ ${name}`); };

await page.goto(BASE);
await page.waitForSelector('#auth-title');
await shot('01-login');

await step('criar conta: validação e volta ao login', async () => {
  await page.getByRole('link', { name: 'Criar conta' }).click();
  await page.getByRole('heading', { name: 'Criar conta' }).waitFor();
  await page.getByLabel('Nome').fill('Pessoa Teste');
  await page.getByLabel('E-mail').fill('pessoa@teste.com');
  await page.getByLabel('Senha', { exact: true }).fill('Teste1234');
  await page.getByLabel('Confirmar senha').fill('Outra1234');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await page.getByText('As senhas precisam ser iguais.').waitFor();
  await shot('01b-criar-conta');
  await page.getByRole('link', { name: 'Entrar' }).click();
  await page.getByRole('heading', { name: 'Acesse o workspace' }).waitFor();
});

await step('senha errada mostra erro claro', async () => {
  await page.getByLabel('Usuário ou e-mail').fill('admin');
  await page.getByLabel('Senha', { exact: true }).fill('errada');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByText('Usuário ou senha incorretos.').waitFor();
});
await step('login admin / admin', async () => {
  await page.getByLabel('Senha', { exact: true }).fill('admin');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForSelector('text=Visão geral');
  await page.getByRole('heading', { level: 1 }).waitFor();
  await shot('02-visao-geral');
});
await step('cadastra cliente', async () => {
  await page.getByRole('link', { name: 'Clientes' }).click();
  await page.getByRole('button', { name: 'Novo cliente' }).click();
  await page.getByLabel('Nome *').fill('Clínica Norte');
  await page.getByLabel('WhatsApp').fill('19999990000');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await page.getByText('Clínica Norte').first().waitFor();
});
await step('cadastra projeto vinculado', async () => {
  await page.getByRole('link', { name: 'Projetos' }).click();
  await page.getByRole('button', { name: 'Novo projeto' }).click();
  await page.getByLabel(/^Nome do projeto/).fill('Landing page Clínica Norte');
  await page.getByLabel('Cliente', { exact: true }).selectOption({ label: 'Clínica Norte' });
  await page.getByRole('textbox', { name: 'Link do projeto' }).fill('https://projeto.example/preview');
  await page.getByRole('group', { name: 'Links de materiais' }).getByRole('button', { name: 'Adicionar link' }).click();
  await page.getByLabel('Endereço do link de materiais 1').fill('arquivos.example/pasta?id=123');
  await page.getByRole('group', { name: 'Links de visualização' }).getByRole('button', { name: 'Adicionar link' }).click();
  await page.getByLabel('Nome do link de visualização 1').fill('Site em teste');
  await page.getByLabel('Endereço do link de visualização 1').fill('https://teste.example/home');
  await page.getByLabel(/^Status/).selectOption({ label: 'Em andamento' });
  await page.getByLabel(/^Prioridade/).selectOption({ label: 'Alta' });
  // Escopo: tira duas etapas que este projeto não vai ter.
  await page.getByRole('checkbox', { name: /Primeiro protótipo/ }).uncheck();
  await page.getByRole('checkbox', { name: /Ajustes finos/ }).uncheck();
  await page.getByLabel('Observações').fill('Cliente quer a página no ar antes do Carnaval.');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await page.getByText('Landing page Clínica Norte').first().waitFor();
  await page.getByRole('button', { name: /Landing page Clínica Norte/ }).first().click();
  await page.getByText('Reunião de arquitetura de informação').waitFor();
  assert.equal(await page.getByText('Primeiro protótipo').count(), 0, 'etapa desmarcada não aparece');
  await page.getByRole('group', { name: 'Andamento de Reunião de briefing' }).getByRole('button', { name: 'Concluído' }).click();
  await page.getByText('1 de 4 etapas concluídas').waitFor();
  await page.getByText('Cliente quer a página no ar antes do Carnaval.').waitFor();
});
await step('links de materiais e de visualização aparecem antes das etapas e podem ser editados sem mudar o link do projeto', async () => {
  const materials = page.getByRole('link', { name: 'Materiais: arquivos.example', exact: true });
  const preview = page.getByRole('link', { name: 'Visualização: Site em teste', exact: true });
  const project = page.getByRole('link', { name: 'Abrir projeto Landing page Clínica Norte' });
  assert.equal(await materials.getAttribute('href'), 'https://arquivos.example/pasta?id=123');
  assert.equal(await materials.getAttribute('target'), '_blank');
  assert.equal(await preview.getAttribute('href'), 'https://teste.example/home');
  assert.equal(await page.getByRole('link', { name: 'Link do projeto: projeto.example', exact: true }).getAttribute('href'), 'https://projeto.example/preview');
  assert.ok(await materials.evaluate(el => { const list = el.closest('ul'); return list === list.parentElement.firstElementChild && list.nextElementSibling.tagName === 'OL'; }));
  await shot('02b-materiais');
  await page.getByRole('button', { name: 'Editar Landing page Clínica Norte' }).click();
  assert.equal(await page.getByRole('textbox', { name: 'Link do projeto' }).inputValue(), 'https://projeto.example/preview');
  assert.equal(await page.getByLabel('Endereço do link de materiais 1').inputValue(), 'https://arquivos.example/pasta?id=123');
  await page.getByLabel('Endereço do link de materiais 1').fill('inválido');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await page.getByText('Confira o link inválido: ele não é um endereço válido.').waitFor();
  await page.getByLabel('Endereço do link de materiais 1').fill('https://arquivos.example/revisao');
  await page.getByRole('group', { name: 'Links de materiais' }).getByRole('button', { name: 'Adicionar outro' }).click();
  await page.getByLabel('Nome do link de materiais 2').fill('Brandbook');
  await page.getByLabel('Endereço do link de materiais 2').fill('https://www.figma.com/design/abc/Brandbook');
  await shot('02c-links-do-projeto');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.equal(await materials.getAttribute('href'), 'https://arquivos.example/revisao');
  assert.equal(await page.getByRole('link', { name: 'Materiais: Brandbook', exact: true }).getAttribute('href'), 'https://www.figma.com/design/abc/Brandbook');
  assert.equal(await preview.getAttribute('href'), 'https://teste.example/home');
  assert.equal(await project.getAttribute('href'), 'https://projeto.example/preview');
  await page.getByText('1 de 4 etapas concluídas').waitFor();
});
await step('links de materiais ficam nos arquivos do cliente e voltam como sugestão no projeto', async () => {
  await page.getByRole('link', { name: 'Clientes', exact: true }).click();
  await page.getByText('Clínica Norte').first().click();
  await page.getByRole('tab', { name: 'Arquivos' }).or(page.getByRole('button', { name: 'Arquivos', exact: true })).first().click();
  await page.getByText('Brandbook', { exact: true }).waitFor();
  await page.getByText('Materiais · Landing page Clínica Norte').first().waitFor();
  await shot('02d-arquivos-do-cliente');
  await page.getByRole('link', { name: 'Projetos', exact: true }).click();
  await page.getByRole('button', { name: 'Novo projeto' }).click();
  await page.getByLabel('Cliente', { exact: true }).selectOption({ label: 'Clínica Norte' });
  await page.getByRole('button', { name: 'Brandbook' }).click();
  assert.equal(await page.getByLabel('Endereço do link de materiais 1').inputValue(), 'https://www.figma.com/design/abc/Brandbook');
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
});
await step('cria demanda atrasada e muda o status', async () => {
  await page.getByRole('link', { name: 'Demandas' }).click();
  await page.getByRole('button', { name: 'Nova demanda' }).click();
  await page.getByLabel('Título *').fill('Wireframe da landing');
  await page.getByLabel('Cliente', { exact: true }).selectOption({ label: 'Clínica Norte' });
  await page.getByLabel('Projeto', { exact: true }).selectOption({ label: 'Landing page Clínica Norte' });
  await page.getByLabel('Prazo').fill('2026-01-10');
  await page.getByLabel('Novo item do checklist').fill('Seções');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await page.getByText('Wireframe da landing').first().waitFor();
  await page.getByText('Atrasado').first().waitFor();
  await page.getByLabel('Status de Wireframe da landing').selectOption({ label: 'Concluído' });
  await page.getByText('Status atualizado').waitFor();
  await shot('03-demandas');
});
await step('lançamento financeiro pendente fora do caixa real', async () => {
  await page.getByRole('link', { name: 'Financeiro' }).first().click();
  await page.getByRole('button', { name: 'Novo lançamento' }).click();
  await page.getByLabel('Descrição *').fill('Landing page Clínica Norte');
  await page.getByLabel('Valor (R$) *').fill('6500,50');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await page.getByText('Lançamento criado').waitFor();
  const kpis = await page.locator('.panel').first().innerText();
  assert.match(kpis, /R\$\s0,00/);
  await shot('04-financeiro');
});
let link;
await step('briefing: gera link e o cliente responde', async () => {
  await page.getByRole('link', { name: 'Briefings' }).click();
  await page.getByRole('heading', { name: 'Briefings', level: 1 }).waitFor();
  await page.getByRole('button', { name: /Landing page/ }).first().click();
  await page.getByRole('dialog').waitFor();
  await page.getByLabel('Cliente', { exact: true }).selectOption({ label: 'Clínica Norte' });
  await page.getByRole('button', { name: 'Gerar link' }).click();
  link = await page.locator('input[readonly]').first().inputValue();
  assert.match(link, /#\/b\/[\w-]{20,}/);
  await page.keyboard.press('Escape');
  const client = await context.newPage();
  await client.goto(link);
  await client.getByLabel('Nome da empresa ou marca').fill('Clínica Norte');
  await client.getByLabel('O que a empresa faz e como começou').fill('Clínica odontológica familiar.');
  await client.getByLabel('Responsável pelas aprovações').fill('Dra. Paula');
  await client.getByRole('button', { name: 'Continuar' }).click();
  await client.getByRole('radio', { name: 'Captar contatos (leads)' }).check();
  await client.getByLabel('O que será oferecido na página').fill('Avaliação gratuita.');
  await client.getByRole('button', { name: 'Continuar' }).click();
  await client.getByRole('button', { name: 'Continuar' }).click();
  await client.getByLabel('Seu nome').fill('Paula Ribeiro');
  await client.getByRole('button', { name: 'Enviar respostas' }).click();
  await client.getByText('Respostas enviadas').waitFor();
  await client.close();
});
await step('dados continuam depois de recarregar', async () => {
  await page.reload();
  await page.getByRole('link', { name: 'Briefings' }).click();
  await page.getByText('Respondido').first().waitFor();
  await page.getByRole('link', { name: /Landing page · Clínica Norte/ }).click();
  await page.getByText('Avaliação gratuita.').waitFor();
  await shot('05-briefing-respondido');
  await page.getByRole('link', { name: 'Projetos', exact: true }).click();
  await page.getByRole('button', { name: /^Landing page Clínica Norte/ }).first().click();
  assert.equal(await page.getByRole('link', { name: 'Materiais: arquivos.example', exact: true }).getAttribute('href'), 'https://arquivos.example/revisao');
  assert.equal(await page.getByRole('link', { name: 'Visualização: Site em teste', exact: true }).getAttribute('href'), 'https://teste.example/home');
  await page.getByRole('link', { name: 'Notificações' }).first().click();
});
await step('tema claro e sair', async () => {
  await page.getByRole('button', { name: 'Ativar modo claro' }).click();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light');
  await page.getByRole('link', { name: 'Visão geral', exact: true }).click();
  await shot('06-tema-claro');
  await page.getByRole('button', { name: 'Sair' }).first().click();
  await page.waitForSelector('#auth-title');
});
await step('celular 390 px', async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel('Usuário ou e-mail').fill('admin');
  await page.getByLabel('Senha', { exact: true }).fill('admin');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByRole('button', { name: 'Abrir navegação' }).waitFor();
  await shot('07-celular');
});

await browser.close();
const real = errors.filter(text => !/favicon|ResizeObserver/.test(text));
console.log(real.length ? `Erros de console:\n${real.join('\n')}` : 'Sem erros de console.');
process.exitCode = real.length ? 1 : 0;
