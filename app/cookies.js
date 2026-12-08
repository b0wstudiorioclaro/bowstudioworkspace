'use strict';

(() => {
  const VERSION = '2026-12-02';
  const KEY = 'bow-cookie-consent';
  let choice;
  try { choice = JSON.parse(localStorage.getItem(KEY)); } catch (_) { /* Preferência disponível apenas nesta página. */ }
  if (choice?.version !== VERSION || !Number.isFinite(Date.parse(choice.savedAt)) ||
      typeof choice.analytics !== 'boolean' || typeof choice.marketing !== 'boolean') choice = null;

  const banner = document.createElement('section');
  banner.className = 'cookie-banner';
  banner.setAttribute('aria-labelledby', 'cookieBannerTitle');
  banner.innerHTML = `<p class="cookie-banner-label">Privacidade</p>
    <h2 id="cookieBannerTitle">Você controla suas preferências</h2>
    <p class="cookie-banner-copy">Usamos armazenamento local para manter o acesso e lembrar sua escolha. As categorias opcionais só serão autorizadas após sua decisão.</p>
    <div class="toolbar cookie-banner-actions">
      <button type="button" class="button" data-cookie-choice="reject">Recusar opcionais</button>
      <button type="button" class="button" data-cookie-choice="accept">Aceitar todos</button>
    </div>
    <button type="button" class="text-button cookie-banner-preferences" data-cookie-preferences>Gerenciar preferências</button>`;
  const dialog = document.createElement('dialog');
  dialog.className = 'cookie-dialog';
  dialog.setAttribute('aria-labelledby', 'cookieDialogTitle');
  dialog.innerHTML = `
    <header class="dialog-head"><h2 id="cookieDialogTitle">Preferências de cookies</h2><button type="button" class="button ghost" data-cookie-close>Fechar</button></header>
    <form>
      <div class="dialog-body stack">
        <p><strong>Necessários</strong> · Sempre ativos. Mantêm a autenticação, a operação local e as preferências da interface.</p>
        <label class="check-field"><input type="checkbox" name="analytics"><span>Analíticos</span></label>
        <label class="check-field"><input type="checkbox" name="marketing"><span>Marketing</span></label>
        <p class="muted">O workspace ainda não usa ferramentas de análise de audiência ou marketing. Consulte a <a href="./cookies.html">Política de Cookies</a>.</p>
      </div>
      <footer class="dialog-footer"><div class="toolbar">
        <button type="button" class="button" data-cookie-choice="reject">Recusar opcionais</button>
        <button type="submit" class="button primary">Salvar preferências</button>
      </div></footer>
    </form>`;
  const form = dialog.querySelector('form');
  banner.hidden = Boolean(choice);
  document.body.append(banner, dialog);
  let opener;

  function save(analytics, marketing) {
    choice = { version: VERSION, savedAt: new Date().toISOString(), analytics, marketing };
    try { localStorage.setItem(KEY, JSON.stringify(choice)); } catch (_) { /* Usa a escolha durante esta visita. */ }
    if (dialog.open) dialog.close();
    banner.hidden = true;
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    save(form.elements.analytics.checked, form.elements.marketing.checked);
  });
  dialog.addEventListener('close', () => {
    if (opener?.isConnected && !opener.closest('[hidden]')) opener.focus({ preventScroll: true });
  });
  document.addEventListener('click', event => {
    const control = event.target.closest('[data-cookie-preferences], [data-cookie-choice], [data-cookie-close]');
    if (!control) return;
    if (control.hasAttribute('data-cookie-close')) { dialog.close(); return; }
    if (control.dataset.cookieChoice) {
      const accept = control.dataset.cookieChoice === 'accept';
      save(accept, accept);
      return;
    }
    event.preventDefault();
    opener = control;
    form.elements.analytics.checked = choice?.analytics === true;
    form.elements.marketing.checked = choice?.marketing === true;
    if (!dialog.open) dialog.showModal();
  });
})();
