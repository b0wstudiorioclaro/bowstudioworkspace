// Varredura de responsividade no modo local: em cada largura, abre todas as rotas e aponta
// elementos que passam da largura da tela, campos com fonte menor que 16px no celular e erros de console.
// Uso: npm run build && npx vite preview --port 4300, depois node tests/e2e/responsive.mjs
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE = process.env.BOW_TEST_URL || 'http://127.0.0.1:4300/';
const OUT = 'artifacts/responsivo';
const WIDTHS = [360, 390, 768, 1024, 1366, 1440, 1920];
const ROUTES = ['/', '/quadro', '/clientes', '/briefings', '/projetos', '/mapa-mental', '/demandas', '/calendario', '/aprovacoes', '/social', '/trafego', '/landing-pages', '/contratos', '/crm', '/financeiro', '/relatorios', '/equipe', '/notificacoes', '/configuracoes', '/perfil'];
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch(process.env.BOW_CHROME ? { executablePath: process.env.BOW_CHROME } : {});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'pt-BR' });
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });

await page.goto(BASE);
await page.waitForSelector('#auth-title');
await page.getByLabel('Usuário ou e-mail').fill('admin');
await page.getByLabel('Senha', { exact: true }).fill('admin');
await page.getByRole('button', { name: 'Entrar' }).click();
await page.getByRole('heading', { level: 1 }).waitFor();

let problems = 0;
for (const width of WIDTHS) {
  await page.setViewportSize({ width, height: width < 768 ? 800 : 900 });
  for (const route of ROUTES) {
    await page.goto(`${BASE}#${route}`);
    await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(400);
    const report = await page.evaluate(mobile => {
      const vw = document.documentElement.clientWidth;
      const wide = [];
      for (const el of document.querySelectorAll('body *')) {
        const box = el.getBoundingClientRect();
        if (!box.width || getComputedStyle(el).position === 'fixed') continue;
        // Ignora o que está dentro de uma área com rolagem horizontal própria.
        let scroller = el.parentElement, inside = false;
        while (scroller && scroller !== document.body) { const o = getComputedStyle(scroller).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') { inside = true; break; } scroller = scroller.parentElement; }
        if (!inside && (box.right > vw + 1 || box.left < -1)) wide.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)} → ${Math.round(box.left)}..${Math.round(box.right)}`);
      }
      const small = mobile ? [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=hidden]), select, textarea')]
        .filter(el => el.getBoundingClientRect().width && parseFloat(getComputedStyle(el).fontSize) < 16).map(el => el.outerHTML.slice(0, 80)) : [];
      return { scroll: document.documentElement.scrollWidth - vw, wide: wide.slice(0, 5), small: small.slice(0, 3) };
    }, width < 1024);
    if (report.scroll > 0 || report.wide.length || report.small.length) {
      problems++;
      console.log(`✖ ${width}px ${route}: excesso ${report.scroll}px`, report.wide, report.small);
      await page.screenshot({ path: `${OUT}/${width}${route.replace(/\//g, '_') || '_inicio'}.png`, fullPage: true });
    }
  }
  console.log(`✔ ${width}px conferido`);
  await page.screenshot({ path: `${OUT}/${width}-visao-geral.png` }).catch(() => {});
}
console.log(problems ? `${problems} tela(s) com problema` : 'Nenhum vazamento horizontal encontrado.');
if (errors.length) console.log('erros de console:', [...new Set(errors)]);
await browser.close();
process.exit(problems ? 1 : 0);
