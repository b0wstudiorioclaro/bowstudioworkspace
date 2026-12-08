'use strict';

// Página pública do briefing: o cliente responde sem conta, pelo token do link.
(() => {
  const F = BowBriefingForms;
  const ROOT = 'bow_studio_v8';
  const app = document.getElementById('briefingApp');
  const params = new URLSearchParams(location.search);
  const token = params.get('t') || '';
  const preview = params.get('preview') === '1';
  const onDevice = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const local = onDevice && params.get('local') === '1';
  const draftKey = `bow-briefing-draft:${token}`;
  const sentKey = `bow-briefing-sent:${token}`;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const store = {
    get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (_) { return null; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) { /* O rascunho vale só nesta visita. */ } },
    remove(key) { try { localStorage.removeItem(key); } catch (_) { /* Navegação privada. */ } }
  };
  let link, types = [], sections = [], step = 0, sending = false, saveTimer;

  function state(title, text, symbol = 'info') {
    app.setAttribute('aria-busy', 'false');
    app.innerHTML = `<section class="briefing-card briefing-state"><span class="briefing-state-icon is-${symbol}" aria-hidden="true"></span>
      <h1 tabindex="-1">${esc(title)}</h1>${text ? `<p>${esc(text)}</p>` : ''}</section>`;
    app.querySelector('h1').focus();
  }

  // O modo local usa o mesmo IndexedDB do workspace local, para testar o fluxo completo no navegador.
  function localStore(entry, update) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('BowStudioWorkspaceLocal', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('workspace');
      request.onerror = () => reject(new Error('O navegador bloqueou o armazenamento local.'));
      request.onsuccess = () => {
        const database = request.result;
        const transaction = database.transaction('workspace', update ? 'readwrite' : 'readonly');
        const table = transaction.objectStore('workspace');
        const get = table.get(entry);
        let result, failure;
        get.onsuccess = () => {
          try {
            result = update ? update(get.result || {}) : get.result || {};
            if (update) table.put(result, entry);
          } catch (error) { failure = error; transaction.abort(); }
        };
        transaction.oncomplete = () => { database.close(); resolve(result); };
        transaction.onabort = transaction.onerror = () => { database.close(); reject(failure || new Error('Não foi possível gravar as respostas.')); };
      };
    });
  }

  let databaseURL;
  async function database() {
    if (databaseURL) return databaseURL;
    const response = await fetch('./firebase-config.json', { cache: 'no-store' });
    const config = await response.json().catch(() => null);
    if (!/^https:\/\/[a-z\d-]+(?:\.[a-z\d-]+)*\.(firebaseio\.com|firebasedatabase\.app)\/?$/i.test(config?.databaseURL || '')) throw new Error('config');
    databaseURL = config.databaseURL.replace(/\/$/, '');
    return databaseURL;
  }

  async function loadLink() {
    if (local) return (await localStore('briefingLinks'))[token] || null;
    const response = await fetch(`${await database()}/${ROOT}/briefingLinks/${token}.json`, { cache: 'no-store', signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error('network');
    return response.json();
  }

  async function submitAnswers(body) {
    if (preview) throw new Error('Esta é uma prévia. As respostas não são enviadas.');
    if (local) {
      await localStore('briefingResponses', all => {
        if (all[token]) throw Object.assign(new Error('Este briefing já foi respondido.'), { sent: true });
        return { ...all, [token]: { ...body, submittedAt: Date.now() } };
      });
      return;
    }
    const response = await fetch(`${await database()}/${ROOT}/briefingResponses/${token}.json`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(20000),
      body: JSON.stringify({ ...body, submittedAt: { '.sv': 'timestamp' } })
    });
    if ([401, 403].includes(response.status)) {
      throw Object.assign(new Error('Este link não aceita mais respostas. Ele pode ter sido respondido, encerrado ou expirado.'), { sent: true });
    }
    if (!response.ok) throw new Error('Não foi possível enviar agora. Confira sua conexão e tente novamente. Suas respostas continuam salvas neste aparelho.');
  }

  function control(sectionId, question) {
    const name = `${sectionId}.${question.id}`;
    const id = `q-${sectionId}-${question.id}`;
    const required = question.required ? ' <span class="required" aria-hidden="true">*</span>' : '';
    const hint = question.hint ? `<small id="${id}-hint">${esc(question.hint)}</small>` : '';
    const described = question.hint ? ` aria-describedby="${id}-hint"` : '';
    if (question.kind === 'choice' || question.kind === 'multi') {
      const type = question.kind === 'choice' ? 'radio' : 'checkbox';
      return `<fieldset class="question options" data-question="${esc(name)}"${question.required ? ' data-required' : ''}${described}>
        <legend>${esc(question.label)}${required}${question.kind === 'multi' ? ' <span class="muted">· pode marcar mais de uma</span>' : ''}</legend>${hint}
        <div class="option-grid">${question.options.map((option, index) => `<label class="option"><input type="${type}" name="${esc(name)}" value="${esc(option)}" id="${id}-${index}"><span>${esc(option)}</span></label>`).join('')}</div></fieldset>`;
    }
    const attributes = `id="${id}" name="${esc(name)}"${question.required ? ' required aria-required="true"' : ''}${described} maxlength="${question.kind === 'textarea' ? F.LIMITS.long : F.LIMITS.short}"`;
    const input = question.kind === 'textarea' ? `<textarea ${attributes} rows="4"></textarea>`
      : `<input ${attributes} type="text"${question.inputMode ? ` inputmode="${esc(question.inputMode)}"` : ''} autocomplete="off">`;
    return `<div class="question" data-question="${esc(name)}"><label for="${id}">${esc(question.label)}${required}</label>${hint}${input}</div>`;
  }

  function render() {
    types = F.normalizeTypes(String(link.types || '').split(','));
    sections = F.sectionsFor(types);
    const steps = [...sections, 'review'];
    app.setAttribute('aria-busy', 'false');
    app.innerHTML = `<section class="briefing-card briefing-intro">
        ${preview ? '<p class="preview-banner" role="note">Prévia da equipe: as respostas não são enviadas.</p>' : ''}
        <p class="eyebrow">Briefing · ${esc(F.typesLabel(types))}</p>
        <h1 id="briefingTitle" tabindex="-1">${esc(link.clientName ? `Olá, ${link.clientName}!` : link.title)}</h1>
        ${link.message ? `<p class="briefing-message">${esc(link.message)}</p>` : ''}
        ${link.expiresAt ? `<p class="muted">Responda até ${esc(new Date(`${link.expiresAt}T12:00:00`).toLocaleDateString('pt-BR'))}.</p>` : ''}
      </section>
      <form id="briefingForm" class="briefing-card briefing-form" novalidate aria-labelledby="briefingTitle">
        <div class="briefing-progress"><div class="between"><span id="stepLabel"></span><span id="stepCount" class="muted"></span></div>
          <progress id="stepProgress" max="${steps.length}" value="1" aria-labelledby="stepLabel"></progress></div>
        ${sections.map((sectionId, index) => {
          const section = F.SECTIONS[sectionId];
          return `<fieldset class="briefing-step" data-step="${index}" hidden><legend class="step-title"><h2>${esc(section.title)}</h2></legend>
            ${section.intro ? `<p class="muted">${esc(section.intro)}</p>` : ''}
            ${section.questions.map(question => control(sectionId, question)).join('')}</fieldset>`;
        }).join('')}
        <fieldset class="briefing-step" data-step="${sections.length}" hidden><legend class="step-title"><h2>Revise e envie</h2></legend>
          <p class="muted">Confira o resumo. Depois do envio, as respostas não podem ser alteradas por este link.</p>
          <div class="question"><label for="respondentName">Seu nome <span class="required" aria-hidden="true">*</span></label><input id="respondentName" name="respondent.name" required aria-required="true" maxlength="160" autocomplete="name"></div>
          <div class="question"><label for="respondentEmail">Seu e-mail</label><input id="respondentEmail" name="respondent.email" type="email" maxlength="200" autocomplete="email" inputmode="email"></div>
          <div id="reviewList" class="review-list"></div>
        </fieldset>
        <p id="formError" class="error" role="alert"></p>
        <div class="briefing-actions">
          <button type="button" class="button ghost" id="prevStep">Voltar</button>
          <span class="save-state muted" id="saveState" role="status"></span>
          <button type="submit" class="button primary" id="nextStep">Continuar</button>
        </div>
      </form>`;
    restore();
    show(step, false);
    const form = app.querySelector('form');
    form.addEventListener('input', () => { clearTimeout(saveTimer); saveTimer = setTimeout(saveDraft, 400); });
    form.addEventListener('change', saveDraft);
    form.addEventListener('submit', event => { event.preventDefault(); advance(); });
    app.querySelector('#prevStep').addEventListener('click', () => show(step - 1));
    app.querySelector('#briefingTitle').focus();
  }

  function collect() {
    const form = app.querySelector('form');
    const data = new FormData(form);
    const raw = {};
    for (const sectionId of sections) {
      raw[sectionId] = {};
      for (const question of F.SECTIONS[sectionId].questions) {
        const name = `${sectionId}.${question.id}`;
        raw[sectionId][question.id] = question.kind === 'multi' ? data.getAll(name) : data.get(name) || '';
      }
    }
    return { raw, respondent: { name: String(data.get('respondent.name') || '').trim(), email: String(data.get('respondent.email') || '').trim() } };
  }

  function saveDraft() {
    if (!app.querySelector('form')) return;
    store.set(draftKey, { ...collect(), step, savedAt: Date.now() });
    const label = app.querySelector('#saveState');
    if (label) label.textContent = 'Rascunho salvo neste aparelho';
  }

  function restore() {
    const draft = store.get(draftKey);
    if (!draft?.raw) return;
    const form = app.querySelector('form');
    for (const [sectionId, answers] of Object.entries(draft.raw)) {
      for (const [questionId, value] of Object.entries(answers || {})) {
        const fields = form.querySelectorAll(`[name="${CSS.escape(`${sectionId}.${questionId}`)}"]`);
        for (const field of fields) {
          if (field.type === 'checkbox') field.checked = Array.isArray(value) && value.includes(field.value);
          else if (field.type === 'radio') field.checked = field.value === value;
          else field.value = typeof value === 'string' ? value : '';
        }
      }
    }
    form.elements['respondent.name'].value = draft.respondent?.name || '';
    form.elements['respondent.email'].value = draft.respondent?.email || '';
    step = Math.min(Number(draft.step) || 0, sections.length);
  }

  function show(index, focus = true) {
    const total = sections.length + 1;
    step = Math.max(0, Math.min(index, sections.length));
    for (const element of app.querySelectorAll('.briefing-step')) element.hidden = Number(element.dataset.step) !== step;
    const review = step === sections.length;
    app.querySelector('#stepLabel').textContent = `Etapa ${step + 1} de ${total}`;
    app.querySelector('#stepCount').textContent = review ? 'Última etapa' : `A seguir: ${step + 1 < sections.length ? F.SECTIONS[sections[step + 1]].title : 'Revisão'}`;
    app.querySelector('#stepProgress').value = step + 1;
    app.querySelector('#prevStep').hidden = step === 0;
    const next = app.querySelector('#nextStep');
    next.textContent = review ? (preview ? 'Envio desativado na prévia' : 'Enviar respostas') : 'Continuar';
    next.disabled = review && preview;
    app.querySelector('#formError').textContent = '';
    if (review) renderReview();
    if (focus) {
      saveDraft();
      app.querySelector(`.briefing-step[data-step="${step}"] h2`).setAttribute('tabindex', '-1');
      app.querySelector(`.briefing-step[data-step="${step}"] h2`).focus();
      app.querySelector('.briefing-form').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  }

  function renderReview() {
    const answers = F.sanitize(types, collect().raw);
    app.querySelector('#reviewList').innerHTML = F.readable(types, answers).map((section, index) => `<section class="review-section">
      <div class="between"><h3>${esc(section.title)}</h3><button type="button" class="text-button" data-edit-step="${index}">Editar</button></div>
      <dl>${section.items.filter(item => item.value).map(item => `<div><dt>${esc(item.label)}</dt><dd>${esc(item.value)}</dd></div>`).join('') || '<p class="muted">Nenhuma resposta nesta etapa.</p>'}</dl></section>`).join('');
    for (const button of app.querySelectorAll('[data-edit-step]')) button.addEventListener('click', () => show(Number(button.dataset.editStep)));
  }

  function validateStep() {
    const current = app.querySelector(`.briefing-step[data-step="${step}"]`);
    for (const element of current.querySelectorAll('[aria-invalid]')) element.removeAttribute('aria-invalid');
    const missing = [];
    for (const question of current.querySelectorAll('.question')) {
      const required = question.matches('[data-required]') || question.querySelector('[required]');
      if (!required) continue;
      const filled = question.matches('fieldset') ? question.querySelector('input:checked') : question.querySelector('input, textarea').value.trim();
      if (!filled) {
        missing.push(question);
        (question.matches('fieldset') ? question : question.querySelector('input, textarea')).setAttribute('aria-invalid', 'true');
      }
    }
    if (!missing.length) return true;
    app.querySelector('#formError').textContent = missing.length === 1 ? 'Preencha o campo obrigatório destacado.' : `Preencha os ${missing.length} campos obrigatórios destacados.`;
    (missing[0].querySelector('input, textarea') || missing[0]).focus();
    return false;
  }

  async function advance() {
    if (sending || (!preview && !validateStep())) return;
    if (step < sections.length) { show(step + 1); return; }
    const { raw, respondent } = collect();
    const answers = F.sanitize(types, raw);
    const gaps = F.missing(types, answers);
    if (gaps.length) { show(sections.indexOf(gaps[0].section)); validateStep(); return; }
    sending = true;
    const button = app.querySelector('#nextStep');
    button.disabled = true;
    button.textContent = 'Enviando…';
    try {
      await submitAnswers({ answers, respondent: { name: respondent.name.slice(0, 160), email: respondent.email.slice(0, 200) } });
      store.remove(draftKey);
      store.set(sentKey, { sentAt: Date.now() });
      state('Respostas enviadas!', 'Obrigado. A equipe do B0W Studio já recebeu o briefing e entra em contato com os próximos passos.', 'done');
    } catch (error) {
      if (error.sent) { store.set(sentKey, { sentAt: Date.now() }); state('Este link não aceita mais respostas', error.message, 'closed'); return; }
      app.querySelector('#formError').textContent = error.message || 'Não foi possível enviar agora.';
      button.disabled = false;
      button.textContent = 'Enviar respostas';
    } finally { sending = false; }
  }

  async function start() {
    if (!F.validToken(token)) { state('Link inválido', 'Confira se o endereço foi copiado por completo ou peça um novo link ao B0W Studio.', 'closed'); return; }
    if (!preview && store.get(sentKey)) { state('Briefing já enviado', 'Recebemos suas respostas por este aparelho. Se precisar complementar, fale com a equipe do B0W Studio.', 'done'); return; }
    try { link = await loadLink(); }
    catch (error) {
      state('Não foi possível abrir o briefing', error.message === 'config' ? 'O link ainda não está disponível. Avise a equipe do B0W Studio.' : 'Confira sua conexão e recarregue a página.', 'closed');
      return;
    }
    if (!link?.types) { state('Briefing não encontrado', 'Este link não existe mais. Peça um novo link ao B0W Studio.', 'closed'); return; }
    if (!preview && link.status !== 'open') { state('Este briefing foi encerrado', 'Fale com a equipe do B0W Studio se ainda quiser enviar as respostas.', 'closed'); return; }
    if (!preview && link.expiresAtMs && link.expiresAtMs < Date.now()) { state('O prazo deste briefing terminou', 'Peça à equipe do B0W Studio para reabrir o link.', 'closed'); return; }
    document.title = `${link.title} | B0W Studio`;
    render();
  }

  start();
})();
