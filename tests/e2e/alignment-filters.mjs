// Com o preview local na porta 4300, execute node tests/e2e/alignment-filters.mjs.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch(process.env.BOW_CHROME ? { executablePath: process.env.BOW_CHROME } : {});
const page = await browser.newPage({ viewport: { width: 1920, height: 1000 }, locale: 'pt-BR', reducedMotion: 'reduce' });
page.setDefaultTimeout(10000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
const nav = page.getByRole('navigation', { name: 'Navegação principal' });
const go = name => nav.getByRole('link', { name, exact: true }).click();
const button = name => page.getByRole('button', { name, exact: true });
const dialog = page.getByRole('dialog');
const save = async () => {
  await dialog.getByRole('button', { name: 'Salvar', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
};

async function review(screen) {
  for (const width of [360, 390, 768, 1024, 1366, 1440, 1920]) {
    await page.setViewportSize({ width, height: width < 768 ? 820 : 1000 });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: 'artifacts/alinhamento/' + screen + '-' + width + '.png', fullPage: true });
    const report = await page.evaluate(() => {
      const issues = [];
      const table = document.querySelector('main .data-table');
      if (table && table.parentElement.scrollWidth > table.parentElement.clientWidth + 1) issues.push('tabela cortada');
      for (const summary of document.querySelectorAll('.project-summary')) {
        const [info, status] = [...summary.children].map(child => child.getBoundingClientRect());
        if (info.right > status.left && info.bottom > status.top) issues.push('nome e status sobrepostos');
      }
      const levels = new Map();
      for (const control of document.querySelectorAll('.status-select')) {
        const box = control.getBoundingClientRect();
        const [left, right] = [...control.querySelectorAll('svg')].map(icon => icon.getBoundingClientRect());
        if (Math.abs(left.left - box.left - (box.right - right.right)) > 1 || Math.abs(left.top - right.top) > 1) issues.push('ícones desalinhados');
        const select = control.querySelector('select');
        if (select.scrollWidth > select.clientWidth + 1) issues.push('texto cortado em ' + select.value);
        if (getComputedStyle(select).textAlign !== 'center') issues.push('texto fora do centro');
        const card = control.closest('article');
        if (card) {
          const lane = card.closest('section');
          const row = lane.getBoundingClientRect().top + '/' + [...lane.querySelectorAll('article')].indexOf(card);
          if (levels.has(row) && Math.abs(levels.get(row) - box.top) > 1) issues.push('fileira desalinhada ' + row);
          levels.set(row, box.top);
        } else {
          if (levels.has('coluna') && Math.abs(levels.get('coluna') - box.left) > 1) issues.push('coluna desalinhada');
          levels.set('coluna', box.left);
        }
      }
      if (document.documentElement.scrollWidth > window.innerWidth) issues.push('excesso horizontal');
      return issues;
    });
    assert.deepEqual(report, [], screen + ' em ' + width + ' px');
  }
  console.log('✔ ' + screen + ' nas sete larguras');
}

try {
  await page.goto(process.env.BOW_TEST_URL || 'http://127.0.0.1:4300/');
  await page.getByLabel('Usuário ou e-mail').fill('admin');
  await page.getByLabel('Senha', { exact: true }).fill('admin');
  await button('Entrar').click();
  await nav.waitFor();
  assert.equal(await nav.locator('a[href$="/landing-pages"]').count(), 0);

  await go('Demandas');
  const tasks = [
    ['Revisar o roteiro da campanha de verão e as peças de lançamento', 'pendente', '2025-02-12'],
    ['Editar fotos', 'em_andamento', '2030-02-12'],
    ['Histórias para a semana de lançamento', 'esperando_material', '2025-02-13'],
    ['Validar briefing', 'esperando_retorno', ''],
    ['Apresentar o novo cardápio', 'em_aprovacao', '2030-03-12'],
    ['Revisar cores', 'pendente', '2030-04-01'],
    ['Verificar a aplicação do logotipo nos cartões e nas embalagens', 'em_andamento', '2030-04-02']
  ];
  for (const [title, status, deadline] of tasks) {
    await button('Nova demanda').click();
    await dialog.getByLabel('Título *').fill(title);
    await dialog.getByLabel('Status', { exact: true }).selectOption(status);
    if (deadline) await dialog.getByLabel('Prazo').fill(deadline);
    await save();
    await page.getByLabel('Status de ' + title).waitFor();
  }
  assert.equal(await page.locator('td[data-label="Prazo"]').getByText('Atrasado').count(), 2);
  await review('demandas');
  await go('Quadro geral');
  await page.locator('article select').nth(tasks.length - 1).waitFor();
  await review('quadro');
  await button('Minimizar colunas').click();
  assert.equal(await page.locator('article select:visible').count(), 0);
  await button('Expandir colunas').click();
  const selector = page.getByLabel('Status de Editar fotos');
  await selector.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.getByRole('region', { name: 'Esperando material' }).getByLabel('Status de Editar fotos').waitFor();
  await go('Demandas');
  await selector.waitFor();
  assert.equal(await selector.inputValue(), 'esperando_material');

  await go('Projetos');
  const projects = [
    ['Café da Serra', 'Landing page', 'em_andamento'],
    ['Café do Vale', 'Branding', 'pendente'],
    ['Loja Aurora', 'Landing page', 'concluido'],
    ['Estúdio Solar', '', 'pendente']
  ];
  for (const [name, category, status] of projects) {
    await button('Novo projeto').click();
    await dialog.getByLabel('Nome do projeto').fill(name);
    await dialog.getByLabel('Categoria').selectOption(category);
    await dialog.getByLabel('Status', { exact: true }).selectOption(status);
    await save();
    await button('Editar ' + name).waitFor();
  }
  const type = page.getByLabel('Tipo de projeto', { exact: true });
  const visible = () => page.locator('main li strong').allTextContents();
  await type.selectOption({ label: 'Landing page' });
  assert.deepEqual(await visible(), ['Café da Serra', 'Loja Aurora']);
  await review('projetos');
  await page.getByLabel('Buscar projeto').fill('Café');
  assert.deepEqual(await visible(), ['Café da Serra']);
  await button('Limpar filtros').click();
  assert.equal((await visible()).length, projects.length);
  await type.selectOption({ label: 'Sem categoria' });
  assert.deepEqual(await visible(), ['Estúdio Solar']);
  await page.setViewportSize({ width: 390, height: 820 });
  await button('Abrir navegação').click();
  await nav.waitFor();
  assert.equal(await nav.locator('a[href$="/landing-pages"]').count(), 0);
  assert.deepEqual(errors, []);
  console.log('✔ Menu, teclado, persistência de status e filtros combinados');
} catch (error) {
  await page.screenshot({ path: 'artifacts/alinhamento/falha.png' });
  console.error(errors);
  throw error;
} finally { await browser.close(); }
