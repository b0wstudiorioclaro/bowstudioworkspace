'use strict';

let db = BowDomain.blank();

const BowApp = (() => {
  const D = BowDomain;
  const S = BowStore;
  const groups = [
    ['Workspace', [['dashboard', 'Visão geral', 'grid'], ['clients', 'Clientes', 'clients'], ['briefings', 'Briefings', 'clipboard'], ['projects', 'Projetos', 'folder'], ['services', 'Demandas', 'tasks'], ['calendar', 'Calendário', 'calendar']]],
    ['Operações', [['social', 'Social Media', 'image'], ['traffic', 'Tráfego Pago', 'target'], ['crm', 'CRM Comercial', 'funnel']]],
    ['Financeiro', [['finance', 'Visão financeira', 'chart'], ['cash', 'Caixa e extrato', 'wallet'], ['receivables', 'Contas a receber', 'downLeft'], ['expenses', 'Despesas', 'upRight'], ['partners', 'Pró-labore', 'receipt']]],
    ['Administração', [['team', 'Equipe', 'user'], ['reports', 'Relatórios', 'list'], ['settings', 'Configurações', 'settings']]]
  ];
  const routeMeta = new Map(groups.flatMap(([group, links]) => links.map(([route, name, icon]) => [route, { group, name, icon }])));
  // Rotas internas ficam fora da navegação e exigem perfil administrador (ou o workspace local).
  routeMeta.set('styleguide', { group: 'Interno', name: 'Styleguide', icon: 'layers' });
  const renderers = new Map(), actions = new Map();
  const view = document.querySelector('#view');
  const shell = document.querySelector('#appShell');
  const loginScreen = document.querySelector('#loginScreen');
  const grainient = document.querySelector('#grainientBackground');
  const sidebar = document.querySelector('#sidebar');
  const overlay = document.querySelector('#sidebarOverlay');
  const topbar = document.querySelector('#topbar');
  const recordDialog = document.querySelector('#recordDialog');
  const searchDialog = document.querySelector('#searchDialog');
  const onMobile = matchMedia('(max-width: 950px)');
  const brandMotion = matchMedia('(prefers-reduced-motion: no-preference)');
  let route = { view: 'dashboard', id: '', tab: '' }, ready = false, timer, syncing, mutating, navMode, toastTimer;
  let brandController, disposeBrand, backgroundController;

  const pref = (name, fallback) => {
    try { return JSON.parse(localStorage.getItem(`bow-ui:${S.profile?.uid || 'local'}:${name}`)) ?? fallback; } catch (_) { return fallback; }
  };
  const setPref = (name, value) => {
    try { localStorage.setItem(`bow-ui:${S.profile?.uid || 'local'}:${name}`, JSON.stringify(value)); } catch (_) { /* Preferência opcional. */ }
  };
  function collapseSections(sections, collapsed) {
    if (!sections.length) return;
    const preference = sections[0].dataset.recordPref;
    const values = { ...pref(preference, {}) };
    for (const section of sections) {
      const id = section.dataset.recordFold;
      if (collapsed) values[id] = true;
      else delete values[id];
      UI.setRecordCollapsed(section, collapsed);
    }
    setPref(preference, values);
  }
  const actor = () => S.profile?.name || S.profile?.email || 'Equipe';
  const entry = (text, target, targetId) => ({ id: D.uid(), time: new Date().toISOString(), actor: actor(), actorId: S.profile?.uid || '', text, target, targetId });
  const log = (data, text, target, targetId) => { data.activity.push(entry(text, target, targetId)); };
  function owners(data = db) { return D.active(data.team).map(person => [person.id, person.name]); }
  function ownerStack(ids) {
    const people = D.list(ids).map(id => D.find(db.team, id)).filter(Boolean);
    if (!people.length) return '<small>Sem responsável</small>';
    const names = people.map(person => person.name).join(', ');
    return `<span class="owner-stack" title="${esc(names)}"><span class="sr-only">${esc(names)}</span>${people.slice(0, 3).map(person => UI.avatar(person.name, person.photoData, 'round')).join('')}${people.length > 3 ? `<small aria-hidden="true">+${people.length - 3}</small>` : ''}</span>`;
  }
  function clientChoices({ none = true } = {}) {
    return [...(none ? [['', 'Sem cliente']] : [['', 'Selecione']]), ...D.active(db.clients).sort((a,b) => a.name.localeCompare(b.name, 'pt-BR')).map(client => [client.id, client.name])];
  }
  function availableClientId(id) {
    const client = D.find(db.clients, id);
    return client && !client.archivedAt ? String(client.id) : '';
  }
  function projectChoices(clientId = '') {
    return [['', 'Sem projeto'], ...D.active(db.projects).filter(project => !clientId || String(project.clientId) === String(clientId))
      .map(project => [project.id, project.name + (clientId ? '' : ` · ${D.find(db.clients, project.clientId)?.name || 'Interno'}`)])];
  }
  function validateProject(projectId, clientId) {
    if (!projectId) return;
    const project = D.find(db.projects, projectId);
    if (!project || project.archivedAt || String(project.clientId || '') !== String(clientId || '')) throw new Error('Escolha um projeto vinculado ao cliente selecionado.');
  }
  const ref = name => actions.get(name);
  const register = (name, handler) => renderers.set(name, handler);
  const handle = (name, handler) => actions.set(name, handler);
  // toast(mensagem, true) para erro; toast(mensagem, { undo, error, duration }) oferece "Desfazer".
  function toast(message, options = false) {
    const { error = options === true, undo, duration = undo ? 7000 : 4200 } = typeof options === 'object' ? options : {};
    const element = document.querySelector('#toast');
    clearTimeout(toastTimer);
    element.classList.toggle('error', error);
    element.textContent = '';
    const text = document.createElement('span');
    text.textContent = String(message).replace(/^([^.!?]+).$/, '$1');
    element.append(text);
    if (typeof undo === 'function') {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'button ghost';
      button.textContent = 'Desfazer';
      button.addEventListener('click', async () => {
        element.textContent = '';
        try { await undo(); } catch (failure) { toast(failure.message || 'Não foi possível desfazer.', true); }
      }, { once: true });
      element.append(button);
    }
    toastTimer = setTimeout(() => { element.textContent = ''; }, duration);
  }

  // Aparência: tema e densidade ficam salvos por usuário; "sistema" acompanha o aparelho.
  const systemLight = matchMedia('(prefers-color-scheme: light)');
  const themePref = () => ['light', 'dark', 'system'].includes(pref('theme', 'dark')) ? pref('theme', 'dark') : 'dark';
  const resolvedTheme = () => themePref() === 'system' ? (systemLight.matches ? 'light' : 'dark') : themePref();
  function applyAppearance() {
    const root = document.documentElement;
    if (!ready) { delete root.dataset.theme; delete root.dataset.density; }
    else {
      root.dataset.theme = resolvedTheme();
      root.dataset.density = pref('density', 'comfortable') === 'compact' ? 'compact' : 'comfortable';
    }
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', ready && resolvedTheme() === 'light' ? '#f4f1ee' : '#0c0c0e');
    document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', ready ? resolvedTheme() : 'dark');
    syncBackground();
  }
  function setAppearance(name, value) {
    setPref(name, value);
    applyAppearance();
    shellRender();
    refresh();
  }

  function syncIndicator() {
    const control = document.querySelector('#syncStatus');
    if (!control) return;
    const state = S.state;
    if (control.getAttribute('aria-label') === state) return;
    control.title = state;
    control.setAttribute('aria-label', state);
    control.innerHTML = `<span class="sync-dot ${state === 'Sincronizado' ? 'sync-good' : state === 'Local' ? '' : 'sync-warning'}"></span><span>${esc(state)}</span>`;
  }
  const overdueCount = () => db.services.filter(item => D.overdue(item)).length;
  const countBadge = count => count ? `<span class="count">${count}</span>` : '';
  function notificationBadge() {
    const count = notifications().length;
    const unread = count > 0 && pref('notice-seen', '') !== notificationKey();
    return { label: `Notificações${unread ? `, ${count} pendentes` : ''}`, dot: unread ? '<span class="unread-dot"></span>' : '' };
  }
  function refreshIndicators() {
    const button = sidebar.querySelector('[data-value="services"]');
    const count = overdueCount();
    const badge = button?.querySelector('.count');
    if (count && badge) badge.textContent = count;
    else if (count) button?.insertAdjacentHTML('beforeend', countBadge(count));
    else badge?.remove();
    const notification = topbar.querySelector('.notification-button');
    const { label, dot } = notificationBadge();
    notification?.setAttribute('aria-label', label);
    const indicator = notification?.querySelector('.unread-dot');
    if (!dot) indicator?.remove();
    else if (!indicator) notification?.insertAdjacentHTML('beforeend', dot);
    syncIndicator();
  }
  function shellRender() {
    const profile = S.profile;
    if (!profile) return;
    const meta = routeMeta.get(route.view);
    const dashboard = route.view === 'dashboard';
    shell.dataset.headingFont = pref('heading-font', 'clash') === 'satoshi' ? 'satoshi' : 'clash';
    const short = { dashboard: 'Visão geral', finance: 'Financeiro', receivables: 'A receber', traffic: 'Tráfego', settings: 'Configurações' };
    const shown = navMode || pref('sidebar-small', false);
    const compact = shown && !onMobile.matches;
    shell.classList.toggle('is-compact', shown);
    const link = ([name, label, icon]) => `<button type="button" class="nav-item" data-act="navigate" data-value="${name}" title="${esc(label)}" ${name === route.view ? 'aria-current="page"' : ''}>${UI.icon(icon, 16)}<span class="nav-label">${esc(label)}</span>${name === 'services' ? countBadge(overdueCount()) : ''}</button>`;
    const customSymbol = safeImage(db.brandSettings?.symbolData);
    const customWordmark = safeImage(db.brandSettings?.wordmarkData);
    const symbol = customSymbol || './logos/simbolo%20b0w%20branca.svg';
    const symbolImage = compact || customSymbol
      ? `<img class="brand-symbol" src="${esc(symbol)}" width="32" height="32" alt="${compact ? 'B0W Studio' : ''}">`
      : '';
    const wordmark = customWordmark
      ? `<img class="brand-custom" src="${esc(customWordmark)}" alt="B0W Studio">`
      : '<img class="brand-logo" src="./logos/logotipo%20b0w%20branca.svg" width="707" height="244" alt="B0W Studio">';
    sidebar.innerHTML = `<div class="brand">${symbolImage}${compact ? '' : wordmark}
      ${UI.action('collapse-nav', shown ? 'Expandir navegação' : 'Recolher navegação', 'sidebar', { iconOnly: true, className: 'sidebar-toggle ghost' })}
      ${UI.action('mobile-nav-close', 'Fechar navegação', 'close', { iconOnly: true, className: 'sidebar-mobile-close ghost' })}</div>
      <nav class="sidebar-items" aria-label="Áreas do workspace">${groups.filter(([group]) => group !== 'Financeiro' || S.hasFinance()).map(([group, links]) => {
        const allowed = links.filter(([id]) => id !== 'settings');
        const open = compact || pref(`nav-${group}`, true) || allowed.some(([id]) => id === route.view);
        return `<details class="nav-group" data-group="${esc(group)}" ${open ? 'open' : ''}><summary>${esc(group)}${UI.icon('chevron', 14)}</summary>${allowed.map(link).join('')}</details>`;
      }).join('')}</nav><div class="sidebar-foot">${link(['settings', 'Configurações', 'settings'])}
        <div class="sidebar-user">${UI.avatar(actor(), '', 'round')}<div class="sidebar-user-copy"><strong>${esc(actor())}</strong><small>${esc(S.local ? 'Dados neste navegador' : S.ROLES[profile.role] || '')}</small></div>
        ${UI.action('logout', 'Sair do workspace', 'logout', { iconOnly: true, className: 'ghost sidebar-logout' })}</div></div>`;
    const { label, dot } = notificationBadge();
    const mobileNav = UI.action('mobile-nav', 'Abrir navegação', 'menu', { iconOnly: true, className: 'mobile-toggle ghost' });
    const search = `<button type="button" class="button search-button" data-act="search" aria-keyshortcuts="Control+K Meta+K" title="Busca global">${UI.icon('search', 16)}<span>Buscar no workspace</span><kbd>Ctrl K</kbd></button>`;
    const notices = `<button type="button" class="button icon-button ghost notification-button" data-act="notifications" aria-label="${label}" title="Notificações">${UI.icon('bell')}${dot}</button>`;
    const agents = `<button type="button" class="button ghost agent-trigger" data-act="agents-open" aria-label="Agentes" title="Agentes">${UI.icon('sparkles', 17)}<span>Agentes</span></button>`;
    const quickAdd = `<button type="button" class="button ${dashboard ? '' : 'primary'}" id="quickAdd" data-act="quick-add" aria-label="Criar novo" title="Criar novo">${UI.icon('plus', 17)}<span>Novo</span></button>`;
    const profileButton = `<button type="button" class="button ghost profile-button" data-act="profile">
      ${UI.avatar(actor(), '', 'round')}<span class="profile-copy"><span class="profile-name">${esc(dashboard ? actor() : actor().split(' ')[0])}</span>${dashboard ? `<small>${esc(profile.email || 'Acesso local')}</small>` : ''}</span><span class="sr-only">, abrir perfil</span>${dashboard ? '' : UI.icon('chevron', 13)}</button>`;
    const sync = '<span class="sync-info" id="syncStatus" role="status"></span>';
    topbar.classList.toggle('overview-header', dashboard);
    topbar.innerHTML = dashboard ? `<div class="overview-intro">${mobileNav}<div class="overview-heading">
        <h1 id="pageTitle" tabindex="-1">Visão geral</h1><p>${esc(new Date().toLocaleDateString('pt-BR', { weekday:'long', day:'numeric', month:'long' }))}</p></div></div>
      <div class="overview-account top-tools">${sync}${notices}${UI.action('open-settings', 'Configurações', 'settings', { iconOnly: true, className: 'ghost header-settings' })}${profileButton}</div>
      <div class="overview-shortcuts" role="group" aria-label="Ações da visão geral">
        ${UI.action('demand-new','Nova demanda','plus',{ className:'primary' })}
        ${UI.action('navigate','Calendário','calendar',{ value:'calendar' })}
        ${BowStore.hasFinance() ? '' : BowDashboard.periodField('overview-period')}</div>
      <div class="overview-tools top-tools">${quickAdd}${agents}${search}</div>` : `<div class="crumb">${mobileNav}<span class="crumb-group">${esc(meta.group)}</span>${UI.icon('right', 13)}<span class="crumb-current">${esc(onMobile.matches ? (short[route.view] || meta.name) : meta.name)}</span></div>
      <div class="top-tools">${sync}${search}${notices}${agents}${quickAdd}${profileButton}</div>`;
    syncIndicator();
  }

  function refresh(focus = '', withShell = false) {
    if (!ready) return;
    if (!routeMeta.has(route.view) || !allowedRoute(route.view)) route = { view: 'dashboard', id: '', tab: '' };
    const active = document.activeElement;
    const selector = !focus && view.contains(active) && active.getAttribute('data-focus');
    const caret = selector && active.type === 'text' ? [active.selectionStart, active.selectionEnd] : null;
    if (withShell) shellRender();
    view.innerHTML = renderers.get(route.view)?.(route) || UI.page(routeMeta.get(route.view).name, UI.empty('Esta área está indisponível.'));
    document.title = `${routeMeta.get(route.view).name} | B0W Studio`;
    const next = focus ? view.querySelector(focus) || topbar.querySelector(focus) : selector ? view.querySelector(`[data-focus="${CSS.escape(selector)}"]`) : null;
    if (next) { next.focus({ preventScroll: true }); if (caret) next.setSelectionRange(...caret); }
    syncIndicator();
  }

  function allowedRoute(name) {
    const group = routeMeta.get(name)?.group;
    return Boolean(routeMeta.has(name) && (S.hasFinance() || group !== 'Financeiro') && (group !== 'Interno' || S.isAdmin()));
  }
  function fromHash() {
    try {
      const [name, id = '', tab = ''] = location.hash.slice(1).split('/').map(decodeURIComponent);
      if (allowedRoute(name)) return { view: name, id, tab };
    } catch (_) { /* Um link inválido abre a visão geral. */ }
    return { view: 'dashboard', id: '', tab: '' };
  }
  function go(name, id = '', tab = '', options = {}) {
    if (!ready || !allowedRoute(name)) return;
    const within = route.view === name && String(route.id) === String(id);
    route = { view: name, id: String(id), tab: String(tab) };
    const hash = [name, id, tab].map(encodeURIComponent).join('/').replace(/\/+$/, '');
    if (location.hash !== `#${hash}`) history[options.replace ? 'replaceState' : 'pushState'](null, '', `#${hash}`);
    closeMobile();
    if (!within) window.scrollTo(0, 0);
    refresh(within ? '' : '#pageTitle', true);
  }

  async function save(update, { message = 'Alterações salvas.', optimistic = false, quiet = false, render = refresh } = {}) {
    if (mutating || S.writing) throw new Error('Aguarde a gravação em andamento.');
    const before = db;
    mutating = true;
    try {
      if (update) {
        db = structuredClone(db);
        update(db);
      }
      if (optimistic) render();
      db = await S.save(db);
      render('', true);
      if (!quiet) toast(message);
      return true;
    } catch (error) {
      db = S.current() || before;
      render('', true);
      throw error;
    } finally { mutating = false; }
  }
  const canRemove = name => D.canRemove(name, S.hasFinance());
  async function confirmDeletion(label, update, { button, impact } = {}) {
    if (document.querySelector('#confirmDialog').open) return false;
    const description = [`“${label}” será excluído definitivamente.`, impact].filter(Boolean).join(' ');
    if (!await UI.confirm('Confirmar exclusão?', description, 'Excluir')) return false;
    await save(update, { message: 'Registro excluído.' });
    if (button && recordDialog.contains(button)) recordDialog.close();
    return true;
  }

  async function remove(name, id, button) {
    if (!canRemove(name)) throw new Error('Seu perfil não pode excluir este registro.');
    const item = D.find(db[name], id);
    if (!item) throw new Error('Este registro não está mais disponível.');
    const label = item.title || item.name || item.description || item.company || 'Registro';
    const impacts = {
      services: 'O conteúdo editorial, o checklist, os comentários e os anexos da demanda também serão excluídos.',
      clients: 'Os vínculos com esse cliente serão removidos dos demais registros.',
      projects: 'As etapas, tarefas e os anexos do projeto também serão excluídos. Demandas e lançamentos serão desvinculados.',
      partners: 'O perfil de equipe do sócio também será removido e suas atribuições serão desfeitas.',
      team: 'As atribuições desse integrante serão desfeitas.',
      incomes: 'Os totais do financeiro serão recalculados.',
      expenses: 'Os totais do financeiro serão recalculados.',
      cashEntries: 'O saldo em caixa será recalculado.'
    };
    return confirmDeletion(label, data => {
      D.removeRecord(data, name, id);
      if (D.OPERATION.includes(name)) log(data, `Excluiu ${label}`, '', '');
    }, { button, impact: impacts[name] });
  }

  function closeMobile() {
    const opened = sidebar.classList.contains('is-open');
    sidebar.classList.remove('is-open');
    overlay.hidden = true;
    document.querySelector('#workspace').inert = false;
    if (opened) topbar.querySelector('[data-act="mobile-nav"]')?.focus();
  }
  function openMobile() {
    sidebar.classList.add('is-open');
    overlay.hidden = false;
    document.querySelector('#workspace').inert = true;
    sidebar.querySelector('[data-act="mobile-nav-close"]')?.focus();
  }
  function notifications() {
    const items = D.active(db.services).filter(item => D.overdue(item) || item.status === 'Aguardando aprovação' || (D.isOpen(item) && item.date >= D.nowDay() && item.date <= D.shift(D.nowDay(), 2)))
      .map(item => ({ title: item.title, description: D.overdue(item) ? 'Atrasada' : item.status === 'Aguardando aprovação' ? item.status : `Prazo em ${prettyDate(item.date)}`, action: 'demand-open', id: item.id }));
    for (const item of typeof BowBriefings === 'undefined' ? [] : BowBriefings.awaitingReview()) items.push({ title: item.title, description: 'Briefing respondido', action: 'briefing-open', id: item.id });
    if (S.hasFinance()) {
      const { pendingIncome, pendingExpense } = D.financially(db);
      for (const [rows, action] of [[pendingIncome, 'income-edit'], [pendingExpense, 'expense-edit']]) {
        items.push(...rows.filter(item => item.due && item.due <= D.shift(D.nowDay(), 2)).map(item => ({ title: item.description, description: `Vence ${prettyDate(item.due)}`, action, id: item.id })));
      }
    }
    return items;
  }
  const notificationKey = () => notifications().map(item => `${item.action}:${item.id}:${item.description}`).sort().join('|');
  function openNotifications() {
    const items = notifications();
    setPref('notice-seen', notificationKey());
    shellRender();
    UI.detail('Notificações', items.length ? `<ul class="row-list">${items.map(item => `<li>${UI.link(item.action, item.title, item.id, item.description)}</li>`).join('')}</ul>` : UI.empty('Nenhum prazo exige atenção.', '', 'bell'));
  }
  function openSearch() {
    searchDialog.innerHTML = `<div class="dialog-head"><h2 id="searchTitle">Busca global</h2><button type="button" class="button icon-button ghost" data-dismiss aria-label="Fechar">${UI.icon('close')}</button></div>
      <label class="search-box">${UI.icon('search')}<span class="sr-only">Buscar clientes, projetos e demandas</span><input type="search" placeholder="Clientes, projetos e demandas"></label><ul class="search-results"></ul>`;
    const input = searchDialog.querySelector('input');
    const results = searchDialog.querySelector('ul');
    const items = [
      ...D.active(db.clients).map(row => [row.id, row.name, row.service, 'Cliente', 'client-open', 'clients']),
      ...D.active(db.projects).map(row => [row.id, row.name, D.find(db.clients, row.clientId)?.name, 'Projeto', 'project-open', 'folder']),
      ...D.active(db.services).map(row => [row.id, row.title, `${row.client || ''} ${row.category || ''}`, 'Demanda', 'demand-open', 'tasks'])
    ];
    function show() {
      const query = D.norm(input.value);
      const matches = query ? items.filter(([, title, meta]) => D.norm(`${title} ${meta || ''}`).includes(query)).slice(0, 18) : items.slice(0, 8);
      results.innerHTML = matches.length ? matches.map(([id, title, meta, label, action, icon]) => `<li><button type="button" class="nav-item" data-act="${action}" data-id="${esc(id)}">${UI.icon(icon)}<span>${esc(title)}<small>${esc([label, meta].filter(Boolean).join(' · '))}</small></span></button></li>`).join('') : `<li>${UI.empty(query ? 'Nenhum resultado.' : 'O workspace ainda está vazio.', '', 'search')}</li>`;
    }
    input.addEventListener('input', show);
    searchDialog.onkeydown = event => {
      const buttons = [...results.querySelectorAll('button')];
      const index = buttons.indexOf(document.activeElement);
      if (event.key === 'Enter' && document.activeElement === input && buttons[0]) { event.preventDefault(); buttons[0].click(); }
      if (event.key === 'ArrowDown') { event.preventDefault(); buttons[Math.min(index + 1, buttons.length - 1)]?.focus(); }
      if (event.key === 'ArrowUp') { event.preventDefault(); (buttons[index - 1] || input).focus(); }
    };
    show();
    if (!searchDialog.open) searchDialog.showModal();
    input.focus();
  }

  function bind() {
    for (const dialog of [recordDialog,searchDialog]) dialog.addEventListener('close', () => {
      if (!dialog.open) dialog.replaceChildren();
    });
    document.addEventListener('click', event => {
      for (const open of document.querySelectorAll('details.menu[open]')) {
        if (!open.contains(event.target) || event.target.closest('.menu-list [data-act]')) open.open = false;
      }
    }, true);
    document.addEventListener('click', async event => {
      const dismiss = event.target.closest('[data-dismiss]');
      if (dismiss) { dismiss.closest('dialog')?.close(); return; }
      const button = event.target.closest('[data-act]');
      if (!button || !ready) return;
      const action = actions.get(button.dataset.act);
      if (!action) return;
      if (searchDialog.contains(button)) searchDialog.close();
      try { await action(button.dataset.id, button.dataset.value, button); }
      catch (error) { toast(error.message || 'Não foi possível concluir a ação.', true); }
    });
    sidebar.addEventListener('toggle', event => {
      if (event.target.matches('details[data-group]') && event.target.isConnected && !(shell.classList.contains('is-compact') && !onMobile.matches)) {
        setPref(`nav-${event.target.dataset.group}`, event.target.open);
      }
    }, true);
    overlay.addEventListener('click', closeMobile);
    onMobile.addEventListener('change', () => { if (!onMobile.matches) closeMobile(); if (ready) shellRender(); });
    document.addEventListener('keydown', event => {
      if (!ready) return;
      const openMenu = document.querySelector('details.menu[open]');
      if (event.key === 'Escape' && openMenu) { openMenu.open = false; openMenu.querySelector('summary').focus(); return; }
      if (openMenu && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
        const items = [...openMenu.querySelectorAll('.menu-list button')];
        const index = items.indexOf(document.activeElement);
        event.preventDefault();
        items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
        return;
      }
      if (event.key === 'Escape' && sidebar.classList.contains('is-open')) closeMobile();
      if (event.key === 'Tab' && sidebar.classList.contains('is-open')) {
        const buttons = [...sidebar.querySelectorAll('button, summary')].filter(element => element.getClientRects().length && getComputedStyle(element).visibility === 'visible');
        const first = buttons[0], last = buttons.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !recordDialog.open) { event.preventDefault(); openSearch(); }
    });
    window.addEventListener('hashchange', () => { route = fromHash(); closeMobile(); refresh('#pageTitle', true); });
    window.addEventListener('bow:sync', syncIndicator);
    window.addEventListener('online', () => poll(true));
    window.addEventListener('focus', () => poll());
    bindLoginTheme();
    bindAccess();
    brandMotion.addEventListener('change', () => { syncBackground(); syncBrand(); });
    systemLight.addEventListener('change', () => { if (ready && themePref() === 'system') applyAppearance(); });
  }

  function syncBackground() {
    grainient.dataset.theme = ready ? resolvedTheme() : loginScreen.dataset.theme;
    grainient.dataset.mode = ready ? 'workspace' : 'login';
    if (!brandMotion.matches) {
      backgroundController?.abort();
      backgroundController = null;
      return;
    }
    if (backgroundController) return;
    backgroundController = new AbortController();
    const { signal } = backgroundController;
    import('./grainient.mjs').then(({ mountGrainient }) => {
      if (!signal.aborted) mountGrainient(grainient, signal);
    }).catch(() => { /* O fundo em CSS permanece visível. */ });
  }

  function stopBrand() {
    brandController?.abort();
    brandController = null;
    disposeBrand?.();
    disposeBrand = null;
  }
  async function syncBrand() {
    if (ready || S.local || !brandMotion.matches) { stopBrand(); return; }
    if (brandController) return;
    brandController = new AbortController();
    const { signal } = brandController;
    try {
      const { mountLoginScene } = await import('./login-scene.mjs');
      if (signal.aborted) return;
      const dispose = await mountLoginScene(document.querySelector('#loginArt'), signal);
      if (signal.aborted) dispose?.();
      else disposeBrand = dispose;
    } catch (_) { /* A imagem do símbolo permanece visível. */ }
  }

  function bindLoginTheme() {
    const screen = document.getElementById('loginScreen');
    const toggle = document.getElementById('loginThemeToggle');
    const system = matchMedia('(prefers-color-scheme: light)');
    const key = 'bow-login-theme';
    let preference;
    try { preference = localStorage.getItem(key); } catch (_) { /* Private storage can be unavailable. */ }

    const render = () => {
      const theme = ['light', 'dark'].includes(preference) ? preference : system.matches ? 'light' : 'dark';
      const label = theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro';
      screen.dataset.theme = theme;
      syncBackground();
      toggle.setAttribute('aria-label', label);
      toggle.title = label;
      toggle.innerHTML = UI.icon(theme === 'dark' ? 'sun' : 'moon');
      toggle.hidden = false;
    };

    toggle.addEventListener('click', () => {
      preference = screen.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(key, preference); } catch (_) { /* Use the preference for this page. */ }
      render();
    });
    system.addEventListener('change', render);
    render();
  }

  function showAccess(mode, message = '') {
    const { step, name, email, acceptedPolicies } = S.access || {};
    const request = mode === 'access' && step === 'request';
    const verify = mode === 'access' && step === 'verify';
    document.querySelector('#loginScreen').hidden = false;
    document.querySelector('#loginForm').hidden = mode !== 'login';
    document.querySelector('#registerForm').hidden = mode !== 'register';
    document.querySelector('#resetForm').hidden = mode !== 'reset';
    const google = document.querySelector('#googleSignIn');
    google.hidden = mode !== 'login' || !google.dataset.available;
    document.querySelector('#accessPanel').hidden = mode !== 'access';
    document.querySelector('#accessRequestForm').hidden = !request;
    document.querySelector('#accessCheckActions').hidden = request;
    document.querySelector('#resendVerification').hidden = !verify;
    document.querySelector('#showRegister').hidden = mode !== 'login';
    document.querySelector('#returnToLogin').hidden = mode === 'login';
    const titles = { verify: 'Confirme seu e-mail', request: 'Solicite acesso', pending: 'Aguardando aprovação' };
    const accessInfo = {
      verify: `Abra o link enviado para ${email} e volte aqui para continuar.`,
      request: 'Informe seu nome para enviar o cadastro a um administrador.',
      pending: 'Sua solicitação está com os administradores do B0W Studio.'
    };
    document.querySelector('#loginTitle').textContent = { register: 'Crie sua conta', login: 'Acesse o workspace', reset: 'Recupere sua senha' }[mode] || titles[step];
    document.querySelector('#accessInfo').textContent = accessInfo[step] || '';
    document.querySelector('#accessNotice').textContent = message;
    document.querySelector('#checkAccess').textContent = verify ? 'Já confirmei o e-mail' : 'Verificar aprovação';
    if (request) {
      const form = document.querySelector('#accessRequestForm');
      form.elements.name.value = name || '';
      document.querySelector('#accessAccept').hidden = acceptedPolicies;
      form.elements.acceptTerms.required = !acceptedPolicies;
    }
    syncBrand();
  }

  function bindAccess() {
    const id = name => document.getElementById(name);
    const forms = ['loginForm', 'registerForm', 'resetForm', 'accessRequestForm'];
    let working = false;
    const result = state => state ? begin(state) : showAccess('access');
    if (S.onDevice) {
      const identifier = id('loginForm').elements.email;
      identifier.type = 'text';
      identifier.inputMode = 'email';
      identifier.placeholder = 'Seu usuário ou e-mail';
      id('loginIdentifierLabel').textContent = 'Usuário ou e-mail';
    }

    async function run(action) {
      if (working) return;
      working = true;
      const buttons = [...id('loginScreen').querySelectorAll('.login-card button')];
      buttons.forEach(button => { button.disabled = true; });
      id('googleSignIn').inert = true;
      id('loginError').textContent = '';
      id('accessNotice').textContent = '';
      id('loginNotice').textContent = '';
      try { await action(); }
      catch (error) {
        if (error.sessionExpired) { S.logout(); showAccess('login'); }
        id('loginError').textContent = error.message || 'Não foi possível conectar.';
      } finally {
        working = false;
        buttons.forEach(button => { button.disabled = false; });
        id('googleSignIn').inert = false;
      }
    }
    function submit(formId, action) {
      id(formId).addEventListener('submit', event => {
        event.preventDefault();
        const form = event.currentTarget;
        const values = Object.fromEntries(new FormData(form));
        run(async () => {
          await action(values);
          form.reset();
          if (formId === 'loginForm') resetPasswordControls();
        });
      });
    }
    submit('loginForm', async ({ email, password, linkGoogle }) => {
      const identifier = email.trim();
      if (S.onDevice && !identifier.includes('@')) {
        await S.signInLocal(identifier, password);
        location.assign(id('localLink').href);
        return;
      }
      result(await S.signIn(identifier, password, linkGoogle === 'on'));
      id('linkGoogle').hidden = true;
    });
    const register = id('registerForm');
    const updatePassword = () => {
      const { password, confirmation } = register.elements;
      const value = password.value;
      const kinds = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter(pattern => pattern.test(value)).length;
      const level = !value ? 0 : value.length < 8 || kinds < 2 ? 1 : value.length < 12 || kinds < 3 ? 2 : 3;
      id('passwordMeter').value = level;
      id('passwordStrength').textContent = ['', 'Fraca', 'Razoável', 'Forte'][level];
      confirmation.setCustomValidity(confirmation.value && value !== confirmation.value ? 'As senhas precisam ser iguais.' : '');
    };
    register.addEventListener('input', updatePassword);
    const passwordButtons = id('loginScreen').querySelectorAll('[data-password]');
    function setPasswordVisibility(button, visible) {
      const input = id(button.dataset.password);
      input.type = visible ? 'text' : 'password';
      const label = input.name === 'confirmation' ? 'confirmação de senha' : 'senha';
      button.setAttribute('aria-label', `${visible ? 'Ocultar' : 'Mostrar'} ${label}`);
      button.innerHTML = UI.icon(visible ? 'eye-off' : 'eye', 20);
    }
    function resetPasswordControls() {
      for (const button of passwordButtons) setPasswordVisibility(button, false);
      updatePassword();
    }
    resetPasswordControls();
    for (const button of passwordButtons) {
      button.hidden = false;
      button.addEventListener('click', () => setPasswordVisibility(button, id(button.dataset.password).type === 'password'));
    }
    submit('registerForm', async ({ name, email, password, confirmation, acceptTerms }) => {
      if (password !== confirmation) throw new Error('As senhas precisam ser iguais.');
      await S.register(name.trim(), email.trim(), password, acceptTerms === 'on');
      showAccess('access');
      register.reset();
      resetPasswordControls();
      try {
        await S.sendVerification();
        id('accessNotice').textContent = 'E-mail de confirmação enviado.';
      } catch (error) {
        id('loginError').textContent = 'A conta foi criada. Use Reenviar e-mail para solicitar o link de confirmação.';
      }
    });
    submit('resetForm', async ({ email }) => {
      await S.resetPassword(email.trim());
      showAccess('login');
      id('loginNotice').textContent = 'Se houver uma conta elegível para recuperação, enviaremos um link para o e-mail informado.';
      id('loginForm').elements.email.focus();
    });
    submit('accessRequestForm', async ({ name, acceptTerms }) => {
      await S.requestAccess(name.trim(), acceptTerms === 'on');
      showAccess('access', 'Solicitação enviada.');
    });
    id('checkAccess').addEventListener('click', () => run(async () => {
      const previous = S.access?.step;
      const state = await S.checkAccess(true);
      result(state);
      if (!state && previous === S.access?.step) {
        id('accessNotice').textContent = previous === 'verify' ? 'O e-mail ainda aguarda confirmação.' : 'O acesso ainda aguarda aprovação.';
      }
    }));
    id('resendVerification').addEventListener('click', () => run(async () => {
      await S.sendVerification();
      id('accessNotice').textContent = 'E-mail de confirmação reenviado.';
    }));
    id('showRegister').addEventListener('click', () => {
      id('loginError').textContent = '';
      const login = id('loginForm').elements;
      login.password.value = '';
      resetPasswordControls();
      id('loginNotice').textContent = '';
      register.elements.email.value = login.email.value.includes('@') ? login.email.value : '';
      showAccess('register');
      register.elements.name.focus();
    });
    id('showReset').addEventListener('click', () => {
      const login = id('loginForm').elements;
      login.password.value = '';
      const email = id('resetForm').elements.email;
      email.value = login.email.value.includes('@') ? login.email.value : '';
      id('loginError').textContent = '';
      id('loginNotice').textContent = '';
      resetPasswordControls();
      showAccess('reset');
      email.focus();
    });
    id('returnToLogin').addEventListener('click', () => {
      const email = S.access?.email || register.elements.email.value || id('resetForm').elements.email.value;
      S.logout();
      forms.forEach(form => { id(form).reset(); });
      resetPasswordControls();
      id('linkGoogle').hidden = true;
      id('loginError').textContent = '';
      id('loginNotice').textContent = '';
      showAccess('login');
      id('loginForm').elements.email.value = email;
      id('loginForm').elements.email.focus();
    });

    let googleScript;
    async function loadGoogle() {
      if (S.local || ready || googleScript) return;
      const clientId = await S.googleClientId().catch(() => '');
      if (!clientId || ready || googleScript) return;
      const script = document.createElement('script');
      googleScript = script;
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      const unavailable = () => {
        script.remove();
        googleScript = null;
        if (!ready && !id('loginForm').hidden && !id('loginNotice').textContent) {
          id('loginNotice').textContent = 'O Google está indisponível. Use seu e-mail e senha ou recarregue a página para tentar novamente.';
        }
      };
      script.onerror = unavailable;
      script.onload = () => {
        const google = window.google?.accounts?.id;
        if (!google) { unavailable(); return; }
        google.initialize({
          client_id: clientId,
          use_fedcm_for_button: true,
          callback: ({ credential }) => {
            if (ready || id('loginForm').hidden) return;
            run(async () => {
              const { state, linkEmail } = await S.signInGoogle(credential);
              if (!linkEmail) { result(state); return; }
              const login = id('loginForm').elements;
              login.email.value = linkEmail;
              login.linkGoogle.checked = false;
              id('linkGoogle').hidden = false;
              id('loginNotice').textContent = 'Entre com sua senha e marque a opção de vincular para usar o Google nos próximos acessos.';
              login.password.focus();
            });
          }
        });
        id('googleSignIn').dataset.available = 'true';
        id('googleSignIn').hidden = ready || id('loginForm').hidden;
        google.renderButton(id('googleButton'), { type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', locale: 'pt-BR' });
      };
      document.head.append(script);
    }
    window.addEventListener('bow:login', loadGoogle);
  }

  function canPoll() {
    return ready && !mutating && !document.hidden &&
      !document.activeElement?.matches('select, input, textarea, [contenteditable="true"]') &&
      !document.querySelector('dialog[open], #view .bulk-toolbar:not([hidden]), [data-dragging]');
  }

  async function poll(force = false) {
    if (syncing || !canPoll()) return;
    syncing = true;
    const hadFinance = S.hasFinance();
    try {
      const state = await S.pull(force, canPoll);
      if (state) {
        if (hadFinance && !S.hasFinance()) clearDocuments();
        db = state;
        if (hadFinance !== S.hasFinance()) window.dispatchEvent(new Event('bow:permissions'));
        refresh('', true);
      }
    } catch (error) {
      if (error.denied || error.sessionExpired) end(error.message);
      else {
        const sync = document.querySelector('#syncStatus');
        if (sync) { sync.title = 'Sem conexão'; sync.setAttribute('aria-label', 'Sem conexão'); sync.innerHTML = '<span class="sync-dot sync-warning"></span><span>Sem conexão</span>'; }
      }
    } finally { syncing = false; }
  }
  function begin(state) {
    db = state;
    ready = true;
    stopBrand();
    route = fromHash();
    if (new URLSearchParams(location.search).get('styleguide') === '1' && allowedRoute('styleguide')) route = { view: 'styleguide', id: '', tab: '' };
    shell.hidden = false;
    loginScreen.hidden = true;
    applyAppearance();
    refresh('', true);
    view.classList.add('is-entering');
    setTimeout(() => view.classList.remove('is-entering'), 700);
    window.dispatchEvent(new Event('bow:workspace-ready'));
    clearInterval(timer);
    timer = setInterval(poll, 5000);
  }
  function end(error = '') {
    clearInterval(timer);
    ready = false;
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
    recordDialog.replaceChildren();
    searchDialog.replaceChildren();
    clearDocuments();
    closeMobile();
    S.logout();
    window.dispatchEvent(new Event('bow:logout'));
    db = D.blank();
    applyAppearance();
    view.textContent = '';
    sidebar.textContent = '';
    topbar.textContent = '';
    shell.hidden = true;
    showAccess('login');
    syncBackground();
    window.dispatchEvent(new Event('bow:login'));
    document.querySelector('#loginError').textContent = error;
    document.querySelector('#loginForm input').focus();
  }
  function accept(state) { db = state; refresh('', true); }
  async function start() {
    bind();
    document.querySelector('#localLink').hidden = !S.onDevice || S.local;
    try {
      const state = await S.start();
      if (state) begin(state);
      else if (S.access) showAccess('access');
    }
    catch (error) { document.querySelector('#loginError').textContent = error.message || 'Não foi possível abrir o workspace.'; }
    if (!ready) {
      syncBrand();
      window.dispatchEvent(new Event('bow:login'));
    }
  }

  handle('navigate', (_, name) => go(name));
  handle('appearance', (_, value) => {
    const [name, choice] = String(value).split(':');
    if (name === 'theme' && ['light', 'dark', 'system'].includes(choice)) setAppearance('theme', choice);
    if (name === 'density' && ['comfortable', 'compact'].includes(choice)) setAppearance('density', choice);
  });
  handle('record-toggle', (_, __, button) => collapseSections([button.closest('[data-record-fold]')], button.getAttribute('aria-expanded') === 'true'));
  handle('collapse-nav', (_, __, button) => {
    navMode = !shell.classList.contains('is-compact');
    setPref('sidebar-small', navMode);
    shellRender();
    sidebar.querySelector(`[data-act="${button.dataset.act}"]`)?.focus();
  });
  handle('mobile-nav', openMobile);
  handle('mobile-nav-close', closeMobile);
  handle('search', openSearch);
  handle('notifications', openNotifications);
  handle('profile', () => UI.detail('Seu perfil', `<div class="stack"><div class="identity">${UI.avatar(actor(), '', 'large round')}<div><strong>${esc(actor())}</strong><small>${esc(S.local ? 'Armazenado neste navegador' : S.ROLES[S.profile.role])}</small><small>${esc(S.profile.email || '')}</small></div></div><div class="toolbar">${UI.action('open-settings', 'Configurações', 'settings')}${UI.action('logout', 'Sair do workspace', 'logout', { className: 'danger' })}</div></div>`, { drawer: false }));
  // No workspace local não há sessão na nuvem: sair volta para a tela de acesso.
  handle('logout', () => { if (S.local) { recordDialog.close(); location.assign(location.pathname); } else end(); });
  handle('open-settings', () => { recordDialog.close(); go('settings'); });
  handle('quick-add', () => UI.detail('Criar novo registro', `<div class="quick-grid">
    ${[['demand-new', 'Demanda', 'tasks'], ['project-new', 'Projeto', 'folder'], ['client-new', 'Cliente', 'clients'], ['briefing-new', 'Briefing', 'clipboard'], ['meeting-new', 'Reunião', 'calendar'],
      ['lead-new', 'Oportunidade', 'funnel'], ['social-new', 'Conteúdo', 'image'], ...(S.hasFinance() ? [['income-new', 'Conta a receber', 'downLeft'], ['expense-new', 'Despesa', 'upRight']] : [])]
      .map(([action, label, icon]) => UI.action(action, label, icon)).join('')}</div>`, { drawer: false }));

  return { start, register, handle, ref, go, refresh, applyAppearance, themePref, resolvedTheme, refreshIndicators, save, canRemove, confirmDeletion, remove, toast, log, entry, actor, pref, setPref, collapseSections, accept, poll, owners, ownerStack, clientChoices, availableClientId, projectChoices, validateProject,
    get route() { return route; }, get busy() { return Boolean(mutating || S.writing); }, clientEditor(id) { return ref('client-edit')?.(id); } };
})();
