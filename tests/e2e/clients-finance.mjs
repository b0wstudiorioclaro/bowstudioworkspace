// Clientes (recorrente × projeto, logo, financeiro no cadastro, arquivos), fechamento do mês, nota de cobrança,
// calendário (clique e arrastar), cores personalizadas e celular sem valores vazando. Modo local, dados fictícios.
// Uso: npm run build && npx vite preview --port 4300, depois node tests/e2e/clients-finance.mjs
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE = process.env.BOW_TEST_URL || 'http://127.0.0.1:4300/';
const OUT = 'artifacts/clientes-financeiro';
mkdirSync(OUT, { recursive: true });
// PNG 1×1 para foto e logo.
const photo = `${OUT}/foto.png`;
writeFileSync(photo, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
const doc = `${OUT}/briefing.txt`;
writeFileSync(doc, 'Briefing fictício para teste.');

const browser = await chromium.launch(process.env.BOW_CHROME ? { executablePath: process.env.BOW_CHROME } : {});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'pt-BR' });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
const shot = name => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
const step = async (name, fn) => { try { await fn(); } catch (error) { await shot('falha').catch(() => {}); console.log('erros de console:', errors); throw error; } console.log(`✔ ${name}`); };
const now = new Date();
const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
const day = n => `${month}-${String(n).padStart(2, '0')}`;
const nav = name => page.getByRole('navigation').getByRole('link', { name, exact: true }).first().click();

await page.goto(BASE);
await page.getByLabel('Usuário ou e-mail').fill('admin');
await page.getByLabel('Senha', { exact: true }).fill('admin');
await page.getByRole('button', { name: 'Entrar' }).click();
await page.getByRole('heading', { level: 1 }).waitFor();
// Marca na janela: um recarregamento de verdade (F5) apaga.
await page.evaluate(() => { window.__semRecarregar = true; });

await step('cadastro do cliente com logo e financeiro; recorrente × projeto separados', async () => {
  await nav('Clientes');
  await page.getByRole('button', { name: 'Novo cliente' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nome *').fill('Flash Pizzaria');
  await dialog.locator('input[type=file]').setInputFiles(photo);
  await dialog.locator('img[src^="data:image"]').waitFor();
  await dialog.getByRole('button', { name: 'Social media', exact: true }).click();
  await dialog.getByRole('button', { name: 'Tráfego pago', exact: true }).click();
  await dialog.getByLabel('WhatsApp').fill('19 99999-0000');
  await dialog.getByLabel('Valor contratado (R$)').fill('4.500,00');
  await dialog.getByLabel('CNPJ ou CPF').fill('00.000.000/0001-00');
  await dialog.getByLabel('Situação do contrato').selectOption('assinado');
  await dialog.getByRole('button', { name: 'Salvar' }).click();
  await dialog.waitFor({ state: 'detached' });
  // Aparece na hora, sem F5.
  await page.getByRole('link', { name: 'Flash Pizzaria', exact: true }).waitFor();
  await page.getByText('R$ 4.500,00').first().waitFor();

  await page.getByRole('button', { name: /^Projetos/ }).click();
  await page.getByRole('button', { name: 'Novo cliente' }).click();
  await page.getByRole('dialog').getByLabel('Nome *').fill('Casa Vértice');
  await page.getByRole('dialog').getByRole('button', { name: 'Salvar' }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  await page.getByRole('link', { name: 'Casa Vértice', exact: true }).waitFor();
  await page.getByText('Cliente cadastrado e projeto criado em Projetos').waitFor();
  assert.equal(await page.getByRole('link', { name: 'Flash Pizzaria', exact: true }).count(), 0, 'recorrente não aparece em projetos');
  await page.getByRole('button', { name: /Recorrentes/ }).click();
  await page.getByText('Tráfego pago').first().waitFor();
  await page.getByRole('link', { name: 'Flash Pizzaria', exact: true }).waitFor();
  assert.equal(await page.getByRole('link', { name: 'Casa Vértice', exact: true }).count(), 0, 'projeto não aparece em recorrentes');
  await page.getByRole('button', { name: /^Todos \d/ }).click();
  await page.getByRole('link', { name: 'Casa Vértice', exact: true }).waitFor();
  await page.getByRole('link', { name: 'Flash Pizzaria', exact: true }).waitFor();
  await shot('01-clientes');
});

await step('página do cliente: arquivos (link do Drive e envio) e nota de cobrança', async () => {
  await page.getByRole('link', { name: 'Flash Pizzaria', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Flash Pizzaria' }).waitFor();
  await page.getByRole('button', { name: 'Arquivos' }).click();
  await page.getByLabel('Link do Drive, Figma ou pasta').fill('https://drive.google.com/drive/folders/teste');
  await page.getByRole('button', { name: 'Adicionar link' }).click();
  await page.getByText('Google Drive', { exact: false }).first().waitFor();
  await page.locator('input[type=file][multiple]').setInputFiles(doc);
  await page.getByText('briefing.txt').waitFor();
  await shot('02-cliente-arquivos');

  await page.getByRole('button', { name: 'Financeiro', exact: true }).click();
  await page.getByRole('button', { name: 'Gerar nota de cobrança' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nota de cobrança' });
  await dialog.getByLabel('Valor (R$)').waitFor();
  await page.waitForFunction(() => document.querySelector('dialog input[inputmode="decimal"]')?.value === '4500');
  await dialog.getByLabel('Vencimento', { exact: true }).fill(day(20));
  await page.evaluate(() => { window.print = () => { window.__printed = true; }; });
  await dialog.getByRole('button', { name: 'Imprimir / salvar PDF' }).click();
  await page.waitForFunction(() => window.__printed === true);
  await page.getByText('Conta a receber lançada').waitFor();
  await shot('03-nota');
  await dialog.getByRole('button', { name: 'Fechar' }).first().click();
  await page.getByText(/^Vence /).first().waitFor();
  // Valor lançado errado: edita direto no cliente e volta ao valor certo.
  await page.getByRole('button', { name: /^Editar Serviço recorrente/ }).click();
  const tx = page.getByRole('dialog', { name: 'Editar lançamento' });
  await tx.getByLabel(/^Valor \(R\$\)/).fill('4.600,00');
  await tx.getByRole('button', { name: 'Salvar' }).click();
  await tx.waitFor({ state: 'detached' });
  await page.getByText('+ R$ 4.600,00').waitFor();
  await page.getByRole('button', { name: /^Editar Serviço recorrente/ }).click();
  await tx.getByLabel(/^Valor \(R\$\)/).fill('4.500,00');
  await tx.getByRole('button', { name: 'Salvar' }).click();
  await tx.waitFor({ state: 'detached' });
  await page.getByText('+ R$ 4.500,00').waitFor();
});

await step('financeiro: a receber + saldo disponível − a pagar no mês e logo ao lado da descrição', async () => {
  await nav('Financeiro');
  const launch = async (values) => {
    await page.getByRole('button', { name: 'Novo lançamento' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Descrição *').fill(values.description);
    await dialog.getByLabel('Tipo *').selectOption(values.type);
    await dialog.getByLabel('Valor (R$) *').fill(values.amount);
    if (values.category) await dialog.getByLabel('Categoria').selectOption(values.category);
    await dialog.getByLabel('Status *').selectOption(values.status);
    await dialog.getByLabel('Vencimento').fill(values.due);
    if (values.status === 'paid') await dialog.getByLabel('Pago em').fill(values.due);
    if (values.partner) await dialog.getByLabel('Sócio (pró-labore)').selectOption({ label: values.partner });
    if (values.client) await dialog.getByLabel('Cliente').selectOption({ label: values.client });
    await dialog.getByRole('button', { name: 'Salvar' }).click();
    await dialog.waitFor({ state: 'detached' });
  };
  await launch({ description: 'Projeto LP', type: 'income', amount: '2800', status: 'paid', due: day(5), client: 'Casa Vértice' });
  await launch({ description: 'Ferramentas', type: 'expense', amount: '900', status: 'paid', due: day(8), category: 'Ferramentas' });
  await launch({ description: 'Pró-labore Admin', type: 'expense', amount: '1500', status: 'pending', due: day(25), category: 'Pró-labore', partner: 'Admin' });
  // 4.500 a receber + 1.900 em caixa (2.800 − 900) − 1.500 a pagar = 4.900.
  // O texto explicativo de "Sobra" também menciona os dois indicadores pendentes.
  const kpi = label => page.locator('.panel', { has: page.locator('span.font-display', { hasText: label }) });
  await kpi('Faturamento do mês').getByText('R$ 7.300,00').waitFor();
  await kpi('Despesas do mês').getByText('R$ 2.400,00').waitFor();
  await kpi('Saldo em caixa').getByText('R$ 1.900,00').waitFor();
  await kpi('Sobra para').getByText('R$ 4.900,00').waitFor();
  await kpi('A pagar no mês').getByText('R$ 1.500,00').waitFor();
  await kpi('A receber no mês').getByText('R$ 4.500,00').waitFor();
  assert.equal(await page.getByText('Saldo projetado').count(), 0);
  const row = page.locator('tr', { hasText: 'Projeto LP' });
  await page.locator('tr', { hasText: 'Flash Pizzaria' }).locator('img').waitFor({ state: 'attached' });
  await row.getByText('Casa Vértice').waitFor();
  await page.getByRole('heading', { name: 'Pró-labore dos sócios' }).waitFor();
  // Sócio clicável: abre o detalhe do pró-labore.
  await page.getByRole('button', { name: /Ver o pró-labore de Admin/ }).click();
  const partner = page.getByRole('dialog');
  await partner.getByText('Pró-labore Admin').waitFor();
  await partner.getByText('Falta pagar').first().waitFor();
  await shot('03b-socio-detalhe');
  await partner.getByRole('button', { name: 'Fechar' }).first().click();
  await partner.waitFor({ state: 'detached' });
  // Lançamentos por mês: o mês seguinte não tem nada; todos os meses volta a mostrar.
  const periodo = page.getByLabel('Período dos lançamentos');
  await periodo.selectOption('all');
  await page.locator('tr', { hasText: 'Projeto LP' }).first().waitFor();
  await periodo.selectOption(day(1).slice(0, 7));
  // Cliente por cliente: só os lançamentos dele e quanto pagou / falta pagar.
  const cliente = page.getByLabel('Cliente dos lançamentos');
  await cliente.selectOption({ label: 'Flash Pizzaria' });
  await page.getByText('Falta pagar R$ 4.500,00').waitFor();
  assert.equal(await page.locator('tr', { hasText: 'Projeto LP' }).count(), 0, 'filtro de cliente esconde os outros');
  await shot('03c-lancamentos-cliente');
  await cliente.selectOption('');
  // Recebimento com valor diferente do lançado: corrige no próprio diálogo.
  await page.getByRole('button', { name: /^Marcar Serviço recorrente .* como recebido/ }).click();
  const recv = page.getByRole('dialog', { name: 'Confirmar recebimento' });
  assert.equal(await recv.getByLabel('Valor recebido (R$)').inputValue(), '4.500,00');
  await recv.getByLabel('Valor recebido (R$)').fill('4.450,00');
  await shot('03d-recebimento');
  await recv.getByRole('button', { name: 'Confirmar' }).click();
  await page.getByText(/4\.450,00 recebido em/).waitFor();
  await page.locator('tr', { hasText: 'Serviço recorrente' }).getByText('+ R$ 4.450,00').waitFor();
  await kpi('Sobra para').getByText('R$ 4.850,00').waitFor();
  await page.waitForTimeout(1500); // animação do gráfico
  await shot('04-financeiro');
});

await step('projetos e social media por cliente', async () => {
  await nav('Projetos');
  await page.locator('.panel', { hasText: 'Projetos ativos' }).getByText('Casa Vértice').first().waitFor();
  await page.getByRole('heading', { name: 'Projetos encerrados' }).waitFor();
  // Projeto criado com o cliente já vem com as 6 etapas do processo.
  await page.getByText('0 de 6 etapas concluídas').waitFor();
  await page.getByRole('button', { name: /^Casa Vértice/ }).first().click();
  await page.getByRole('group', { name: 'Andamento de Primeiro protótipo' }).getByRole('button', { name: 'Em andamento' }).click();
  await page.getByText('0 de 6 etapas concluídas').waitFor();
  await page.locator('.panel', { hasText: 'Projetos ativos' }).getByText('Em andamento').first().waitFor();
  await shot('04a-projetos');
  await nav('Social Media');
  const cliente = page.getByLabel('Cliente', { exact: true });
  await cliente.selectOption({ label: 'Flash Pizzaria' });
  await page.getByText(/0 conteúdos/).waitFor();
  await page.getByRole('button', { name: /^Planejamento \(0\)/ }).waitFor();
  await page.getByRole('button', { name: 'Planejar conteúdo' }).click();
  const dialog = page.getByRole('dialog');
  assert.equal(await dialog.getByLabel('Cliente').evaluate(el => el.selectedOptions[0]?.textContent), 'Flash Pizzaria', 'novo conteúdo já vem com o cliente escolhido');
  await dialog.getByLabel('Pauta *').fill('Pizza da semana');
  await dialog.getByRole('button', { name: 'Salvar' }).click();
  await dialog.waitFor({ state: 'detached' });
  await page.getByRole('button', { name: /^Planejamento \(1\)/ }).waitFor();
  await page.getByText('Pizza da semana').waitFor();
  await shot('04-social-cliente');
  // Quadro geral: colunas minimizáveis (ficam salvas no aparelho).
  await nav('Quadro geral');
  const pendente = page.getByRole('button', { name: /^Pendente/ }).first();
  assert.equal(await pendente.getAttribute('aria-expanded'), 'true');
  await pendente.click();
  assert.equal(await pendente.getAttribute('aria-expanded'), 'false');
  await page.getByRole('button', { name: 'Minimizar colunas' }).click();
  await page.getByRole('button', { name: 'Expandir colunas' }).click();
  assert.equal(await pendente.getAttribute('aria-expanded'), 'true');
});

await step('calendário: clicar abre a demanda e arrastar muda o prazo', async () => {
  await nav('Demandas');
  await page.getByRole('button', { name: /Nova demanda/ }).first().click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Título *').fill('Arte do post');
  await form.getByLabel('Prazo').fill(day(10));
  await form.getByRole('button', { name: 'Salvar' }).click();
  await form.waitFor({ state: 'detached' });
  await nav('Calendário');
  const chip = page.locator('button[draggable="true"]', { hasText: 'Arte do post' }).first();
  await chip.waitFor();
  const target = page.getByRole('button', { name: new RegExp(`^${day(17).split('-').reverse().join('/')},`) });
  const cell = target.locator('xpath=..');
  await chip.dragTo(cell);
  await page.getByText(/movido para/).waitFor();
  await cell.getByText('Arte do post').waitFor();
  await cell.getByText('Arte do post').click();
  const edit = page.getByRole('dialog', { name: 'Editar demanda' });
  await edit.waitFor();
  assert.equal(await edit.getByLabel('Prazo').inputValue(), day(17));
  await edit.getByRole('button', { name: 'Cancelar' }).click();
  await shot('05-calendario');
});

await step('cores personalizadas em Configurações', async () => {
  await nav('Configurações');
  await page.getByRole('button', { name: 'Aparência' }).click();
  await page.getByLabel(/Cor principal/).fill('#3366ff');
  const brand = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--brand').trim());
  assert.equal(brand, '#3366ff');
  await shot('06-cores');
  await page.getByRole('button', { name: 'Restaurar cores padrão' }).click();
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--brand').trim()), '#ff422a');
});

await step('tags próprias e aplicativo em Configurações', async () => {
  await nav('Configurações');
  await page.getByRole('button', { name: 'Tags', exact: true }).click();
  await page.getByLabel(/^Nome da tag/).fill('Fotografia');
  await page.getByRole('radio', { name: 'Verde' }).click();
  await page.getByRole('checkbox', { name: /^Projetos/ }).check();
  await page.getByRole('button', { name: 'Criar tag' }).click();
  await page.getByText('Aparece em: Clientes, Projetos').waitFor();
  await shot('06a-tags');
  await nav('Clientes');
  await page.getByRole('button', { name: 'Novo cliente' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Fotografia', exact: true }).waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
  await nav('Configurações');
  await page.getByRole('button', { name: 'Aplicativo', exact: true }).click();
  await page.getByRole('heading', { name: 'Workspace no computador' }).waitFor();
  await shot('06b-aplicativo');
});

assert.equal(await page.evaluate(() => window.__semRecarregar), true, 'nenhuma ação recarregou a página');

for (const width of [360, 390]) {
  await step(`celular ${width} px: valores dentro das caixas`, async () => {
    await page.setViewportSize({ width, height: 844 });
    await page.getByRole('button', { name: 'Abrir navegação' }).click();
    await page.getByRole('link', { name: 'Financeiro', exact: true }).click();
    await page.getByRole('heading', { name: 'Pró-labore dos sócios' }).waitFor();
    const overflow = await page.evaluate(() => [...document.querySelectorAll('.panel strong')].filter(el => {
      const box = el.closest('.panel').getBoundingClientRect(), own = el.getBoundingClientRect();
      return own.right > box.right + 1 || el.scrollWidth > el.clientWidth + 1;
    }).map(el => el.textContent));
    assert.deepEqual(overflow, [], `valores vazando: ${overflow.join(', ')}`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'sem rolagem horizontal');
    await shot(`07-financeiro-${width}`);
    await page.getByRole('button', { name: 'Abrir navegação' }).click();
    await page.getByRole('link', { name: 'Calendário' }).click();
    await page.getByRole('button', { name: new RegExp(`^${day(17).split('-').reverse().join('/')},`) }).click();
    await page.locator('section[aria-labelledby="day-title"]').getByText('Arte do post').waitFor();
    await shot(`08-calendario-${width}`);
  });
}


await step('limpar dados mantém a plataforma', async () => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await nav('Configurações');
  await page.getByRole('button', { name: 'Limpar dados', exact: true }).first().click();
  await page.locator('section').getByRole('button', { name: 'Limpar dados' }).click();
  const dialog = page.getByRole('dialog');
  assert.equal(await dialog.getByRole('button', { name: 'Apagar tudo' }).isDisabled(), true, 'só apaga depois de digitar LIMPAR');
  await dialog.getByLabel('Digite LIMPAR para confirmar').fill('LIMPAR');
  await dialog.getByRole('button', { name: 'Apagar tudo' }).click();
  await page.getByText('Dados limpos').waitFor();
  await nav('Clientes');
  await page.getByText('Nenhum cliente cadastrado').waitFor();
  await nav('Configurações');
  await page.getByRole('button', { name: 'Tags', exact: true }).click();
  await page.getByText('Fotografia').first().waitFor();
});
console.log(errors.length ? `erros de console: ${JSON.stringify(errors)}` : 'Sem erros de console.');
await browser.close();
process.exit(errors.length ? 1 : 0);
