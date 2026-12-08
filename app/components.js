'use strict';

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const safeUrl = (value) => {
  try {
    const parsed = new URL(String(value || '').trim());
    return ['https:', 'http:'].includes(parsed.protocol) && !parsed.username && !parsed.password ? parsed.href : '';
  } catch (_) { return ''; }
};
const safeImage = value => /^data:image\/(?:png|jpeg|webp|gif|avif);base64,[A-Za-z0-9+/=]+$/i.test(value || '') ? value : safeUrl(value);
const safePdf = value => /^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/i.test(value || '') ? value : safeUrl(value);

const UI = (() => {
  const D = BowDomain;
  const icons = {
    grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    clients: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM22 21v-2a4 4 0 0 0-3-3.9M16 3a4 4 0 0 1 0 8',
    folder: 'M3 7V5a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z',
    tasks: 'M9 6h12M9 12h12M9 18h12M3 6l1 1 2-2M3 12h2M3 18h2',
    calendar: 'M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
    image: 'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM8.5 8.5h.01M3 17l5-5 4 4 4-5 5 6',
    target: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0ZM12 12h.01',
    funnel: 'M3 4h18l-7 8v6l-4 2v-8z',
    chart: 'M3 3v18h18M7 16l4-5 4 2 5-7',
    wallet: 'M20 8V5a2 2 0 0 0-2-2L5 6a2 2 0 0 0-2 2v12a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-4M3 8h17a1 1 0 0 1 1 1v2m1 0h-5a2.5 2.5 0 0 0 0 5h5zM17 13.5h.01',
    downLeft: 'M17 7 7 17m0-8v8h8',
    upRight: 'm7 17 10-10m-8 0h8v8',
    arrow: 'M4 12h15m-6-6 6 6-6 6',
    left: 'm15 18-6-6 6-6',
    right: 'm9 18 6-6-6-6',
    chevron: 'm6 9 6 6 6-6',
    receipt: 'M5 3l2 2 2-2 3 2 3-2 2 2 2-2v18l-2-2-2 2-3-2-3 2-2-2-2 2ZM9 9h6m-6 4h6',
    user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m12-14a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
    settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM10 2h4l.5 3 2 .9L19 4l2 3-2 2.4V12l2 2-2 4-2.6-1-2.2 1-.4 3h-4l-.5-3-2-1-2.6 1-2-4L5 12V9.4L3 7l2-3 2.5 1.9 2-.9Z',
    search: 'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0Zm-2 4 6 6',
    eye: 'M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
    'eye-off': 'm3 3 18 18M10 6.2c.6-.1 1.3-.2 2-.2 6.4 0 10 6 10 6a17 17 0 0 1-3 3.2M6.6 7.7A17 17 0 0 0 2 12s3.6 6 10 6a12 12 0 0 0 4.2-.8M9 12a3 3 0 0 0 3 3',
    bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Zm-8 12a2 2 0 0 0 4 0',
    plus: 'M12 5v14m-7-7h14',
    sparkles: 'M12 3l2.1 6.9L21 12l-6.9 2.1L12 21l-2.1-6.9L3 12l6.9-2.1ZM19 2v4m-2-2h4',
    close: 'm6 6 12 12M18 6 6 18',
    menu: 'M4 6h16M4 12h16M4 18h16',
    sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42m0-14.14-1.42 1.42m-11.3 11.3-1.42 1.42M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
    moon: 'M20.99 13.48A9 9 0 0 1 10.52 3.01a9 9 0 1 0 10.47 10.47Z',
    sidebar: 'M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM9 4v16',
    clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 6v6l4 2',
    circle: 'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
    check: 'm5 12 4 4L19 6',
    play: 'm8 5 12 7-12 7z',
    pause: 'M9 5v14M15 5v14',
    alert: 'M12 3 2 21h20ZM12 9v5m0 3h.01',
    hourglass: 'M6 3h12M6 21h12M7 3v4l5 5-5 5v4m10-18v4l-5 5 5 5v4',
    box: 'm12 3 9 5v8l-9 5-9-5V8Zm-9 5 9 5 9-5m-9 5v8',
    list: 'M9 6h12M9 12h12M9 18h12M3 6h.01M3 12h.01M3 18h.01',
    board: 'M3 4h18v16H3zM9 4v16m6-16v16',
    edit: 'm15 4 5 5L9 20l-6 1 1-6ZM13 6l5 5',
    link: 'm10 14 4-4M9 16l-2 2a3 3 0 0 1-4-4l4-4a3 3 0 0 1 4 0m2-2 2-2a3 3 0 1 1 4 4l-4 4a3 3 0 0 1-4 0',
    upload: 'M12 15V3m-4 4 4-4 4 4M4 15v5h16v-5',
    download: 'M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5',
    archive: 'M4 8v12h16V8M3 3h18v5H3zM10 12h4',
    trash: 'M3 6h18M9 6V3h6v3m4 0-1 15H6L5 6m5 4v7m4-7v7',
    star: 'm12 3 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9z',
    note: 'M4 3h16v14h-8l-5 4v-4H4ZM8 7h8m-8 5h6',
    layers: 'm12 3 9 5-9 5-9-5zM3 12l9 5 9-5m-18 4 9 5 9-5',
    refresh: 'M20 7a9 9 0 0 0-15-2L2 8m0-5v5h5m-3 9a9 9 0 0 0 15 2l3-3m0 5v-5h-5',
    logout: 'M10 3H4v18h6m-1-9h12m-4-4 4 4-4 4',
    send: 'M22 2 11 13M22 2l-7 20-4-9-9-4Z',
    clipboard: 'M9 3h6v4H9zM9 5H6a1 1 0 0 0-1 1v15a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-3M9 12h6m-6 4h4',
    copy: 'M8 8h12v12H8zM16 8V4H4v12h4',
    whatsapp: 'M3 21l1.6-4.7A8.5 8.5 0 1 1 8 19.6Zm6-12c0 3.5 2.5 6 6 6l1.3-1.6-2-1-1 .8a4.4 4.4 0 0 1-2.5-2.5l.8-1-1-2Z',
    mail: 'M3 5h18v14H3zM3 6l9 7 9-7'
  };
  const icon = (name, size = 18) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name] || icons.circle}"/></svg>`;
  const styles = {
    Pendente: ['neutral', 'circle'], Planejado: ['neutral', 'circle'], Planejamento: ['neutral', 'circle'], 'Em andamento': ['blue', 'play'],
    Agendado: ['purple', 'calendar'], Agendamento: ['purple', 'calendar'], 'Aguardando aprovação': ['amber', 'hourglass'], Aprovação: ['amber', 'hourglass'],
    'Aguardando material': ['cyan', 'box'], Concluído: ['green', 'check'], Recebido: ['green', 'check'], Pago: ['green', 'check'],
    Publicação: ['green', 'check'], Ativo: ['green', 'circle'], Atrasado: ['red', 'alert'], Pausado: ['orange', 'pause'],
    Cancelado: ['neutral', 'close'], Encerrado: ['neutral', 'archive'], Perdido: ['red', 'close'],
    Rascunho: ['neutral', 'edit'], 'Aguardando resposta': ['amber', 'hourglass'], Respondido: ['blue', 'clipboard'], Analisado: ['green', 'check'], Expirado: ['red', 'alert']
  };
  // Botão: variantes primary, (secondary padrão), ghost e danger em className; iconOnly; loading mostra o indicador e bloqueia cliques.
  const action = (name, label, symbol, opts = {}) => `<button type="button" class="button ${opts.className || ''} ${opts.iconOnly ? 'icon-button' : ''}" data-act="${esc(name)}"${opts.id != null ? ` data-id="${esc(opts.id)}"` : ''}${opts.value != null ? ` data-value="${esc(opts.value)}"` : ''}${opts.disabled ? ' disabled' : ''}${opts.loading ? ' aria-busy="true"' : ''}${opts.iconOnly ? ` aria-label="${esc(label)}" data-tooltip="${esc(label)}"` : ''}${opts.keys ? ` aria-keyshortcuts="${esc(opts.keys)}"` : ''}>${symbol ? icon(symbol, opts.small ? 15 : 17) : ''}${opts.iconOnly ? '' : `<span>${esc(label)}</span>`}</button>`;
  function busy(button, on = true) {
    if (!button) return;
    button.toggleAttribute('aria-busy', on);
    if (on) button.setAttribute('aria-busy', 'true');
    button.disabled = on;
  }
  const link = (name, label, id, subtitle = '') => `<button type="button" class="text-button record-link" data-act="${esc(name)}" data-id="${esc(id)}">${esc(label)}${subtitle ? `<small>${esc(subtitle)}</small>` : ''}</button>`;
  const tone = label => Object.hasOwn(styles, label) ? styles[label][0] : 'neutral';
  const badge = (label, fallback) => {
    const [toneName, symbol] = Object.hasOwn(styles, label) ? styles[label] : [fallback || 'neutral', 'circle'];
    return `<span class="badge tone-${toneName}">${icon(symbol, 13)}${esc(label)}</span>`;
  };
  const chip = label => `<span class="chip">${esc(label)}</span>`;
  const switchField = (label, name, { checked = false, hint = '', id = '', value = 'on' } = {}) =>
    `<label class="switch-field"><input type="checkbox" role="switch" name="${esc(name)}" value="${esc(value)}"${id ? ` id="${esc(id)}"` : ''}${checked ? ' checked' : ''}><span>${esc(label)}${hint ? `<small>${esc(hint)}</small>` : ''}</span></label>`;
  // Controle segmentado: um grupo de botões com aria-pressed; o valor vai em data-value.
  const segmented = (act, values, active, label) => `<div class="segmented" role="group" aria-label="${esc(label)}">${values.map(([value, title, symbol]) =>
    `<button type="button" data-act="${esc(act)}" data-value="${esc(value)}" aria-pressed="${String(value) === String(active)}">${symbol ? icon(symbol, 15) : ''}${esc(title)}</button>`).join('')}</div>`;
  // Menu suspenso acessível por teclado (details/summary nativo); itens: [ação, rótulo, ícone, { id, value, danger }] ou '-'.
  const menu = (label, symbol, items, { iconOnly = false, className = '', align = '' } = {}) => `<details class="menu"><summary class="button ${className} ${iconOnly ? 'icon-button' : ''}" aria-label="${esc(label)}"${iconOnly ? ` data-tooltip="${esc(label)}"` : ''}>${symbol ? icon(symbol, 17) : ''}${iconOnly ? '' : `<span>${esc(label)}</span>${icon('chevron', 13)}`}</summary>
    <div class="menu-list ${align === 'start' ? 'align-start' : ''}" role="menu">${items.map(item => item === '-' ? '<hr>' : `<button type="button" role="menuitem" class="${item[3]?.danger ? 'menu-danger' : ''}" data-act="${esc(item[0])}"${item[3]?.id != null ? ` data-id="${esc(item[3].id)}"` : ''}${item[3]?.value != null ? ` data-value="${esc(item[3].value)}"` : ''}>${item[2] ? icon(item[2], 16) : ''}<span>${esc(item[1])}</span></button>`).join('')}</div></details>`;
  const banner = (toneName, title, text = '', actions = '') => `<div class="banner tone-${esc(toneName)}" role="${toneName === 'red' ? 'alert' : 'status'}">${icon(toneName === 'red' ? 'alert' : toneName === 'green' ? 'check' : 'bell', 18)}<div><strong>${esc(title)}</strong>${text ? `<p>${esc(text)}</p>` : ''}</div>${actions ? `<div class="toolbar">${actions}</div>` : ''}</div>`;
  function sparkline(values = [], label = '') {
    const points = values.map(Number).filter(Number.isFinite);
    if (points.length < 2) return '';
    const min = Math.min(...points), max = Math.max(...points), span = max - min || 1;
    const path = points.map((value, index) => `${index ? 'L' : 'M'}${(index * 96 / (points.length - 1)).toFixed(1)} ${(25 - (value - min) / span * 22).toFixed(1)}`).join(' ');
    return `<svg class="sparkline" viewBox="0 0 96 28" role="img" aria-label="${esc(label || 'Tendência')}"><path d="${path}"/></svg>`;
  }
  // KPI: valor, variação contra o período anterior e minigráfico opcional.
  function kpi({ label, value, delta = null, deltaLabel = 'vs. período anterior', spark = [], action = '', actionValue = '', inverse = false }) {
    const direction = delta == null || !Number.isFinite(delta) ? '' : delta > 0.0005 ? 'up' : delta < -0.0005 ? 'down' : 'flat';
    const good = direction === 'flat' ? 'flat' : (direction === 'up') !== inverse ? 'up' : 'down';
    const deltaHtml = direction ? `<span class="delta ${good}" title="${esc(deltaLabel)}">${icon(direction === 'down' ? 'downLeft' : direction === 'up' ? 'upRight' : 'arrow', 13)}${esc(`${Math.abs(delta * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`)}<span class="sr-only"> ${direction === 'up' ? 'de alta' : direction === 'down' ? 'de queda' : 'estável'} ${esc(deltaLabel)}</span></span>` : '<span></span>';
    const inside = `<span class="kpi-label">${esc(label)}</span><strong class="kpi-value">${esc(value)}</strong><span class="kpi-foot">${deltaHtml}${sparkline(spark, `Tendência de ${label}`)}</span>`;
    return action ? `<button type="button" class="kpi" data-act="${esc(action)}" data-value="${esc(actionValue)}">${inside}</button>` : `<div class="kpi">${inside}</div>`;
  }
  const card = (title, html, { footer = '', className = '' } = {}) => `<section class="card ${className}">${title ? `<h3 class="card-title">${esc(title)}</h3>` : ''}${html}${footer ? `<div class="card-foot">${footer}</div>` : ''}</section>`;
  const options = (values, selected) => values.map(entry => {
    const [value, label] = Array.isArray(entry) ? entry : [entry, entry];
    return `<option value="${esc(value)}"${String(value) === String(selected) ? ' selected' : ''}>${esc(label)}</option>`;
  }).join('');
  const statusSelect = (demand, statuses = D.STATUSES) => {
    const value = D.status(demand);
    const [tone, symbol] = styles[value];
    const values = value === 'Cancelado' ? [...statuses, value] : statuses;
    return `<label class="status-select tone-${tone}">${icon(symbol, 13)}<select data-status="${esc(demand.id)}" data-focus="demand-status-${esc(demand.id)}" aria-label="Alterar status de ${esc(demand.title)}">${options(values, value)}</select>${icon('chevron', 13)}</label>`;
  };
  function updateStatusSelect(control, next) {
    const input = control.querySelector('select');
    const nextInput = next.querySelector('select');
    if (control.className !== next.className) control.className = next.className;
    if (!control.firstElementChild.isEqualNode(next.firstElementChild)) control.firstElementChild.replaceWith(next.firstElementChild);
    if (input.getAttribute('aria-label') !== nextInput.getAttribute('aria-label')) input.setAttribute('aria-label', nextInput.getAttribute('aria-label'));
    if (input.options.length !== nextInput.options.length) input.innerHTML = nextInput.innerHTML;
    if (input.value !== nextInput.value) input.value = nextInput.value;
  }
  const initials = value => String(value || '?').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  const avatar = (name, source, opts = '') => {
    const image = safeImage(source);
    return `<span class="avatar ${opts}" aria-hidden="true">${image ? `<img src="${esc(image)}" alt="" loading="lazy">` : esc(initials(name))}</span>`;
  };

  const empty = (message, detail = '', symbol = 'box', call = '') => `<div class="empty-state"><span class="empty-icon">${icon(symbol, 20)}</span><strong>${esc(String(message).replace(/^([^.]+).$/, '$1'))}</strong>${detail ? `<p>${esc(detail)}</p>` : ''}${call ? `<div class="empty-action">${call}</div>` : ''}</div>`;
  const loading = label => `<div class="skeleton" role="status" aria-label="${esc(label)}"><span aria-hidden="true"></span><span aria-hidden="true"></span></div>`;
  const panel = (title, html, control = '', className = '') => `<section class="panel ${className}"><div class="panel-head"><h2>${esc(title)}</h2>${control}</div>${html}</section>`;
  function recordSection(title, html, { id, count, preference, lane = false, dropStatus = '' }) {
    const collapsed = Boolean(BowApp.pref(preference, {})[id]);
    const contentId = `${id}-content`;
    const label = lane ? badge(title) : `<span>${esc(title)}</span>`;
    return `<section class="record-fold${lane ? ' lane' : ''}${collapsed ? ' is-collapsed' : ''}" aria-label="${esc(title)}" data-record-fold="${esc(id)}" data-record-pref="${esc(preference)}"${dropStatus ? ` data-drop-status="${esc(dropStatus)}"` : ''}>
      <h2><button type="button" class="record-toggle" data-act="record-toggle" aria-controls="${esc(contentId)}" aria-expanded="${!collapsed}">
        ${label}<span class="record-count">· <span data-record-count>${count}</span></span>${icon('chevron', 16)}</button></h2>
      <div id="${esc(contentId)}" class="record-fold-body"${collapsed ? ' inert' : ''}><div>${html}</div></div></section>`;
  }
  function setRecordCollapsed(section, collapsed) {
    const toggle = section.querySelector(':scope > h2 > button');
    const content = section.querySelector(':scope > .record-fold-body');
    if (collapsed && content.contains(document.activeElement)) toggle.focus({ preventScroll: true });
    toggle.setAttribute('aria-expanded', String(!collapsed));
    section.classList.toggle('is-collapsed', collapsed);
    content.inert = collapsed;
  }
  const page = (title, html, controls = '', detail = '') => `<header class="page-head"><div><h1 id="pageTitle" tabindex="-1">${esc(title)}</h1>${detail ? `<p>${esc(detail)}</p>` : ''}</div>${controls ? `<div class="page-actions">${controls}</div>` : ''}</header>${html}`;
  const tabs = (id, values, active, label) => `<nav class="tabs" aria-label="${esc(label)}">${values.map(([value, title, symbol]) => `<button type="button" data-act="${id}" data-value="${esc(value)}" ${active === value ? 'aria-current="page"' : ''}>${symbol ? icon(symbol, 16) : ''}${esc(title)}</button>`).join('')}</nav>`;
  const table = (labels, rows, emptyHtml, caption = '') => rows.length
    ? `<div class="table-scroll" tabindex="0"${caption ? ` role="region" aria-label="Tabela: ${esc(caption)}"` : ''}><table role="table">${caption ? `<caption class="sr-only">${esc(caption)}</caption>` : ''}<thead role="rowgroup"><tr role="row">${labels.map(label => `<th role="columnheader" scope="col">${label}</th>`).join('')}</tr></thead><tbody role="rowgroup">${rows.map(row => `<tr role="row">${row.map((cell, index) => `<td role="cell" data-label="${esc(labels[index]?.replace(/<[^>]*>/g, '') || '')}">${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : emptyHtml;

  function input(label, name, { value = '', type = 'text', choices, optional = false, span = false, min, max, step, accept, hint } = {}) {
    const access = `name="${esc(name)}" ${optional ? '' : 'required'}`;
    const control = choices ? `<select ${access}${type === 'multiple' ? ' multiple size="4"' : ''}>${type === 'multiple'
      ? choices.map(([id, title]) => `<option value="${esc(id)}"${D.list(value).map(String).includes(String(id)) ? ' selected' : ''}>${esc(title)}</option>`).join('')
      : options(choices, value)}</select>` : type === 'textarea' ? `<textarea ${access} rows="3">${esc(value)}</textarea>`
      : `<input type="${type}" ${access}${type === 'file' ? ` accept="${accept || ''}"` : ` value="${esc(value)}"`}${min != null ? ` min="${esc(min)}"` : ''}${max != null ? ` max="${esc(max)}"` : ''}${step != null ? ` step="${esc(step)}"` : ''}>`;
    return `<label class="field ${span ? 'full' : ''}"><span>${esc(label)}</span>${control}${hint ? `<small>${esc(hint)}</small>` : ''}</label>`;
  }

  function transition(dialog, focus) {
    if (!dialog.open) dialog.showModal();
    (dialog.querySelector(focus) || dialog.querySelector('button')).focus();
  }

  function form({ title, fields, save, submit = 'Salvar', drawer = false, detail = '', actions = '', after }) {
    const dialog = document.querySelector('#recordDialog');
    dialog.onclose = null;
    dialog.classList.toggle('drawer', drawer);
    dialog.innerHTML = `<div class="dialog-head"><div><h2 id="recordTitle">${esc(title)}</h2>${detail ? `<p>${esc(detail)}</p>` : ''}</div><button type="button" class="button icon-button ghost" data-dismiss aria-label="Fechar">${icon('close')}</button></div>
      <form><div class="dialog-body form-grid">${fields}</div><div class="dialog-footer"><p class="error" role="alert"></p><div class="toolbar">${actions}<button type="button" class="button" data-dismiss>Cancelar</button><button type="submit" class="button primary">${esc(submit)}</button></div></div></form>`;
    const element = dialog.querySelector('form');
    element.onsubmit = async event => {
      event.preventDefault();
      const button = element.querySelector('[type="submit"]');
      button.disabled = true;
      const error = element.querySelector('.error');
      error.textContent = '';
      try {
        const formData = new FormData(element);
        if (await save(Object.fromEntries(formData), formData, element) === false) return;
        if (after && dialog.open) dialog.addEventListener('close', after, { once: true });
        else after?.();
        if (dialog.open) dialog.close();
      } catch (failure) { error.textContent = failure.message || 'Não foi possível salvar.'; }
      finally { button.disabled = false; }
    };
    transition(dialog, 'input:not([type="hidden"]), select, textarea');
    return element;
  }

  function detail(title, content, { header = '', drawer = true, onClose } = {}) {
    const dialog = document.querySelector('#recordDialog');
    dialog.classList.toggle('drawer', drawer);
    const container = document.createElement('div');
    container.className = 'dialog-body';
    container.innerHTML = content;
    if (dialog.open && dialog.querySelector('.dialog-tools')) {
      dialog.querySelector('#recordTitle').textContent = title;
      dialog.querySelector('.dialog-tools').innerHTML = header;
      dialog.querySelector('.dialog-body').replaceWith(container);
    } else {
      dialog.innerHTML = `<div class="dialog-head"><h2 id="recordTitle">${esc(title)}</h2><div class="toolbar dialog-tools">${header}</div><button type="button" class="button ghost icon-button" data-dismiss aria-label="Fechar">${icon('close')}</button></div>`;
      dialog.append(container);
      transition(dialog, '[data-dismiss]');
    }
    dialog.onclose = onClose || null;
    return dialog;
  }

  function confirm(title, message, label) {
    const dialog = document.querySelector('#confirmDialog');
    dialog.innerHTML = `<div class="dialog-head"><h2 id="confirmTitle">${esc(title)}</h2></div><div class="dialog-body"><p>${esc(message)}</p></div>
      <form class="dialog-footer toolbar" method="dialog"><button class="button" value="cancel" autofocus>Cancelar</button><button class="button danger" value="confirm">${esc(label)}</button></form>`;
    dialog.returnValue = '';
    dialog.showModal();
    return new Promise(resolve => dialog.addEventListener('close', () => resolve(dialog.returnValue === 'confirm'), { once: true }));
  }

  const progress = (value, label = 'Progresso') => `<div class="progress-line"><progress max="100" value="${Number(value) || 0}" aria-label="${esc(label)}"></progress><b>${Number(value) || 0}%</b></div>`;
  const download = (name, content, type) => {
    const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }));
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = name; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const csv = (name, rows) => download(name, '\ufeff' + rows.map(row => row.map(value => {
    const text = String(value ?? '');
    return '"' + (typeof value !== 'number' && /^[\s]*[=+@-]/.test(text) ? "'" : '') + text.replace(/"/g, '""') + '"';
  }).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
  const fileData = (file, limit = 5 * 1024 * 1024) => new Promise((resolve, reject) => {
    if (!file?.size) return resolve('');
    if (file.size > limit) return reject(new Error('O arquivo é maior que o limite deste campo. Use um link compartilhável.'));
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
    reader.readAsDataURL(file);
  });

  return { tone, chip, switchField, segmented, menu, banner, sparkline, kpi, card, busy, icon, action, link, badge, statusSelect, updateStatusSelect, avatar, options, empty, loading, panel, recordSection, setRecordCollapsed, page, tabs, table, input, form, detail, confirm, progress, download, csv, fileData };
})();
