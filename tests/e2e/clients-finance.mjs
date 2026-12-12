// Clientes ativos × encerrados, situação do contrato, pró-labore por sócio, gráfico e troca de foto (modo local, dados fictícios).
// Uso: npm run build && npx vite preview --port 4300, depois node tests/e2e/clients-finance.mjs
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE = process.env.BOW_TEST_URL || 'http://127.0.0.1:4300/';
const OUT = 'artifacts/clientes-financeiro';
mkdirSync(OUT, { recursive: true });
// PNG 1×1 para a troca de foto.
const photo = `${OUT}/foto.png`;
writeFileSync(photo, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));

const browser = await chromium.launch(process.env.BOW_CHROME ? { executablePath: process.env.BOW_CHROME } : {});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'pt-BR' });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
const shot = name => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
const step = async (name, fn) => { try { await fn(); } catch (error) { await shot('falha').catch(() => {}); console.log('erros de console:', errors); throw error; } console.log(`✔ ${name}`); };
const month = new Date().toISOString().slice(0, 7);
const day = n => `${month}-${String(n).padStart(2, '0')}`;

await page.goto(BASE);
await page.getByLabel('Usuário ou e-mail').fill('admin');
await page.getByLabel('Senha', { exact: true }).fill('admin');
await page.getByRole('button', { name: 'Entrar' }).click();
await page.getByRole('heading', { level: 1 }).waitFor();

const newClient = async (name, status) => {
  await page.getByRole('button', { name: 'Novo cliente' }).click();
  await page.getByLabel('Nome *').fill(name);
  await page.getByLabel('Status da parceria *').selectOption(status);
  await page.getByLabel('Serviços contratados').fill('SM, LP');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
};

await step('clientes separados em ativos e encerrados', async () => {
  await page.getByRole('link', { name: 'Clientes' }).click();
  await newClient('Flash Pizzaria', 'ativo');
  await newClient('Watertech', 'encerrado');
  const active = page.locator('section', { has: page.getByRole('heading', { name: 'Clientes ativos' }) });
  const closed = page.locator('section', { has: page.getByRole('heading', { name: 'Clientes encerrados' }) });
  await active.getByText('Flash Pizzaria').waitFor();
  await closed.getByText('Watertech').waitFor();
  assert.equal(await active.getByText('Watertech').count(), 0);
});

await step('contrato: situação aparece na lista sem recarregar a página', async () => {
  await page.getByRole('button', { name: /Contrato de Flash Pizzaria: Sem contrato/ }).click();
  await page.getByLabel('Situação do contrato *').selectOption('assinado');
  await page.getByLabel('Vigência até').fill('2030-01-31');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await page.getByRole('button', { name: /Contrato de Flash Pizzaria: Assinado/ }).waitFor();
  await page.getByText('até 31/01/2030').waitFor();
  await shot('01-clientes');
});

await step('pró-labore do sócio: pago e a pagar no mês', async () => {
  await page.getByRole('link', { name: 'Financeiro' }).click();
  const launch = async (values) => {
    await page.getByRole('button', { name: 'Novo lançamento' }).click();
    await page.getByLabel('Descrição *').fill(values.description);
    await page.getByLabel('Tipo *').selectOption(values.type);
    await page.getByLabel('Valor (R$) *').fill(values.amount);
    if (values.category) await page.getByLabel('Categoria').selectOption(values.category);
    await page.getByLabel('Status *').selectOption(values.status);
    await page.getByLabel('Vencimento').fill(values.due);
    if (values.status === 'paid') await page.getByLabel('Pago em').fill(values.due);
    if (values.partner) await page.getByLabel('Sócio (pró-labore)').selectOption({ label: values.partner });
    await page.getByRole('button', { name: 'Salvar' }).click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
  };
  await launch({ description: 'Mensalidade Flash', type: 'income', amount: '4500', status: 'paid', due: day(3) });
  await launch({ description: 'Projeto LP', type: 'income', amount: '2800', status: 'paid', due: day(12) });
  await launch({ description: 'Ferramentas', type: 'expense', amount: '900', status: 'paid', due: day(8), category: 'Ferramentas' });
  await launch({ description: 'Pró-labore Admin (1ª parte)', type: 'expense', amount: '1500', status: 'paid', due: day(10), category: 'Pró-labore', partner: 'Admin' });
  await launch({ description: 'Pró-labore Admin (2ª parte)', type: 'expense', amount: '1500', status: 'pending', due: day(25), category: 'Pró-labore', partner: 'Admin' });
  const panel = page.locator('section', { has: page.getByRole('heading', { name: 'Pró-labore dos sócios' }) });
  await panel.getByText('Admin').first().waitFor();
  await panel.getByText('50% de R$ 3.000,00 pago').waitFor();
  await page.waitForTimeout(1800); // animação do gráfico
  await shot('02-financeiro');
});

await step('troca da própria foto na equipe', async () => {
  await page.getByRole('link', { name: 'Equipe' }).click();
  await page.getByLabel('Trocar minha foto').setInputFiles(photo);
  await page.getByText('Foto atualizada').waitFor();
  await page.locator('img[src^="data:image/png"]').first().waitFor();
  await shot('03-equipe');
});

await step('quadro geral legível', async () => {
  await page.getByRole('link', { name: 'Quadro geral' }).click();
  await page.getByRole('heading', { level: 1 }).waitFor();
  await shot('04-quadro');
});

await step('celular 390 px', async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Abrir navegação' }).click();
  await page.getByRole('link', { name: 'Financeiro' }).click();
  await page.getByRole('heading', { name: 'Pró-labore dos sócios' }).waitFor();
  await shot('05-financeiro-390');
  await page.getByRole('button', { name: 'Abrir navegação' }).click();
  await page.getByRole('link', { name: 'Clientes' }).click();
  await page.getByRole('heading', { name: 'Clientes encerrados' }).waitFor();
  await shot('06-clientes-390');
});

console.log(errors.length ? `erros de console: ${JSON.stringify(errors)}` : 'Sem erros de console.');
await browser.close();
process.exit(errors.length ? 1 : 0);
