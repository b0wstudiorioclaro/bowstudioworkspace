'use strict';

// Briefings enviados aos clientes: criação do link, acompanhamento das respostas e conversão em projeto e demandas.
const BowBriefings = (() => {
  const A = BowApp, D = BowDomain, U = UI, S = BowStore, F = BowBriefingForms;
  const ALL = F.TYPE_IDS;
  const shortcuts = [...F.TYPES.map(([id, label]) => [id, label]), ['all', 'Completo']];
  const shortcutIcons = { landing: 'layers', social: 'image', traffic: 'target', identity: 'star', all: 'clipboard' };
  const shortcutText = {
    landing: 'Objetivo, oferta, seções e integrações da página.',
    social: 'Redes, tom de voz, pilares e formatos de conteúdo.',
    traffic: 'Objetivo, verba, público e rastreamento das campanhas.',
    identity: 'Personalidade, estilo, cores e aplicações da marca.',
    all: 'Os quatro questionários em um único link.'
  };
  const starterDemands = {
    landing: [['Estruturar o wireframe da landing page', 'Website', 3], ['Escrever a copy da landing page', 'Website', 5], ['Desenvolver e publicar a landing page', 'Website', 12]],
    social: [['Planejar o calendário editorial', 'Social Media', 3], ['Definir a linha visual dos posts', 'Social Media', 5]],
    traffic: [['Configurar contas, pixel e conversões', 'Tráfego Pago', 2], ['Montar a estrutura das campanhas', 'Tráfego Pago', 5]],
    identity: [['Montar o painel de referências', 'Identidade Visual', 3], ['Criar as propostas de logotipo', 'Identidade Visual', 10]]
  };
  const projectCategory = types => types.length === 1 ? { identity: 'Identidade visual', landing: 'Landing page' }[types[0]] || 'Outro' : 'Outro';
  let responses = null, loadedAt = 0, loading = null, loadError = '';

  const record = id => D.find(db.briefings, id);
  const typesOf = row => F.normalizeTypes(D.list(row.types));
  const responseOf = row => row && responses?.[row.token];
  const statusOf = row => D.briefingStatus(row, responseOf(row));
  const clientLabel = row => D.clientOf(db, row)?.name || row.client || 'Sem cliente';
  const linkFor = row => {
    const url = new URL('./briefing.html', location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('t', row.token);
    if (S.local) url.searchParams.set('local', '1');
    return url.href;
  };
  const chips = row => `<span class="chip-row">${typesOf(row).map(id => `<span class="chip">${esc(F.typeLabel(id))}</span>`).join('')}</span>`;
  const when = value => value ? prettyDate(String(value).slice(0, 10)) : '—';

  // Respostas vêm do nó público e são carregadas sob demanda, com intervalo mínimo entre leituras.
  function ensure(force = false) {
    if (loading || (!force && Date.now() - loadedAt < 20000)) return loading;
    loading = S.briefingResponses().then(found => {
      responses = found || {};
      loadError = '';
    }).catch(error => {
      responses = responses || {};
      loadError = error.message || 'Não foi possível consultar as respostas.';
    }).finally(() => {
      loadedAt = Date.now();
      loading = null;
      syncResponded();
      if (['briefings', 'clients', 'dashboard'].includes(A.route.view)) A.refresh();
      A.refreshIndicators();
    });
    return loading;
  }

  function syncResponded() {
    const pending = D.active(db.briefings).filter(row => responseOf(row)?.submittedAt && !row.respondedAt);
    if (!pending.length || A.busy) return;
    A.save(data => {
      for (const item of pending) {
        const row = D.find(data.briefings, item.id);
        if (!row || row.respondedAt) continue;
        row.respondedAt = new Date(responseOf(item).submittedAt).toISOString();
        A.log(data, `${clientLabel(row)} respondeu o briefing ${row.title}`, 'briefing-open', row.id);
      }
    }, { quiet: true }).catch(() => { /* A próxima leitura tenta de novo. */ });
  }

  const awaitingReview = () => D.active(db.briefings).filter(row => statusOf(row) === 'Respondido');

  function table(rows) {
    return U.table(['Briefing', 'Serviços', 'Status', 'Enviado', 'Resposta', '<span class="sr-only">Ações</span>'], rows.map(row => [
      U.link('briefing-open', row.title, row.id, clientLabel(row)), chips(row), U.badge(statusOf(row)), when(row.sentAt),
      row.respondedAt ? when(row.respondedAt) : row.expiresAt ? `Até ${prettyDate(row.expiresAt)}` : '—',
      `<div class="toolbar row-actions">${row.closedAt || row.respondedAt ? '' : U.action('briefing-share', `Enviar ${row.title}`, 'send', { id: row.id, iconOnly: true, className: 'ghost' })}
        ${A.canRemove('briefings') ? U.action('briefing-delete', `Excluir ${row.title}`, 'trash', { id: row.id, iconOnly: true, className: 'ghost' }) : ''}</div>`
    ]), U.empty('Nenhum briefing neste grupo.', '', 'clipboard'), 'Briefings');
  }

  function listPage() {
    ensure();
    const query = A.pref('briefing-query', '');
    const items = D.active(db.briefings).filter(row => D.norm(`${row.title} ${clientLabel(row)}`).includes(D.norm(query)))
      .sort((a, b) => String(b.sentAt || b.createdAt || '').localeCompare(String(a.sentAt || a.createdAt || '')));
    const groups = [
      ['briefing-review', 'Respondidos para analisar', items.filter(row => statusOf(row) === 'Respondido')],
      ['briefing-waiting', 'Aguardando resposta', items.filter(row => ['Aguardando resposta', 'Expirado', 'Rascunho'].includes(statusOf(row)))],
      ['briefing-done', 'Analisados e encerrados', items.filter(row => ['Analisado', 'Encerrado'].includes(statusOf(row)))]
    ];
    const launcher = `<section class="briefing-launcher" aria-labelledby="briefingLauncherTitle"><h2 id="briefingLauncherTitle" class="sr-only">Começar um briefing</h2>
      ${shortcuts.map(([id, label]) => `<button type="button" class="briefing-type${id === 'all' ? ' is-complete' : ''}" data-act="briefing-new" data-value="${id}">
        <span class="briefing-type-icon">${U.icon(shortcutIcons[id], 20)}</span><strong>${esc(label)}</strong><small>${esc(shortcutText[id])}</small></button>`).join('')}</section>`;
    const filter = `<div class="filter-bar"><label class="field filter-search"><span>Buscar briefing</span><input data-briefing-filter="briefing-query" data-focus="briefing-query" value="${esc(query)}" placeholder="Cliente ou título"></label></div>`;
    const notice = loadError ? `<p class="notice-line" role="status">${U.icon('alert', 16)}${esc(loadError)}</p>` : '';
    const content = items.length || query
      ? groups.filter(([, , rows], index) => rows.length || (!index && !items.length)).map(([id, title, rows]) => U.recordSection(title, `<div class="panel table-panel">${table(rows)}</div>`, { id, count: rows.length, preference: 'briefing-collapsed' })).join('')
      : `<div class="panel">${U.empty('Nenhum briefing enviado ainda.', 'Escolha um tipo acima para gerar o link e mandar ao cliente pelo WhatsApp ou e-mail.', 'clipboard')}</div>`;
    return U.page('Briefings', `<div class="stack">${launcher}${filter}${notice}<div class="stack record-groups">${content}</div></div>`,
      U.action('briefing-new', 'Novo briefing', 'plus', { className: 'primary', value: '' }),
      'Envie o questionário, o cliente responde pelo link e as respostas voltam para cá.');
  }

  function answersPanel(row, response) {
    const sections = F.readable(typesOf(row), response.answers);
    return `<div class="stack briefing-answers">${sections.map(section => `<section class="panel"><div class="panel-head"><h2>${esc(section.title)}</h2></div>
      <dl class="answer-list">${section.items.map(item => `<div><dt>${esc(item.label)}</dt><dd class="multiline${item.value ? '' : ' muted'}">${esc(item.value || 'Sem resposta')}</dd></div>`).join('')}</dl></section>`).join('')}</div>`;
  }

  function detail(route) {
    ensure();
    const row = record(route.id);
    if (!row || row.archivedAt) return U.page('Briefing indisponível', U.empty('Este briefing não está disponível.', '', 'clipboard', U.action('navigate', 'Voltar para briefings', 'left', { value: 'briefings' })));
    const response = responseOf(row);
    const status = statusOf(row);
    const client = D.clientOf(db, row);
    const project = D.find(db.projects, row.projectId);
    const answered = Boolean(response?.submittedAt);
    const meta = (label, value) => `<div><dt>${esc(label)}</dt><dd>${value}</dd></div>`;
    const summary = `<section class="panel briefing-summary"><div class="between"><div class="identity">${U.avatar(clientLabel(row), client?.logoData)}<div>
        ${client ? U.link('client-open', client.name, client.id, 'Cliente') : `<strong>${esc(clientLabel(row))}</strong><small>Cliente sem cadastro</small>`}</div></div>${U.badge(status)}</div>
      ${chips(row)}
      <dl class="record-meta">${meta('Enviado em', when(row.sentAt))}${meta('Prazo para resposta', row.expiresAt ? prettyDate(row.expiresAt) : '—')}
        ${meta('Respondido em', when(row.respondedAt || (answered && new Date(response.submittedAt).toISOString())))}
        ${meta('Projeto', project ? U.link('project-open', project.name, project.id) : '—')}${meta('Responsáveis', A.ownerStack(row.ownerIds))}</dl>
      ${response?.respondent?.name ? `<p class="muted">Preenchido por ${esc(response.respondent.name)}${response.respondent.email ? ` · ${esc(response.respondent.email)}` : ''}</p>` : ''}</section>`;
    const next = answered ? `<section class="panel briefing-next"><div class="panel-head"><h2>Próximos passos</h2></div><div class="toolbar">
        ${U.action('agents-briefing', 'Analisar com IA', 'sparkles', { id: row.id, className: 'primary' })}
        ${project ? '' : U.action('briefing-project', 'Criar projeto', 'folder', { id: row.id })}
        ${U.action('briefing-demands', 'Criar demandas iniciais', 'tasks', { id: row.id })}
        ${U.action('briefing-copy', 'Copiar respostas', 'copy', { id: row.id })}
        ${row.reviewedAt ? U.action('briefing-review', 'Reabrir análise', 'refresh', { id: row.id, className: 'ghost' }) : U.action('briefing-review', 'Marcar como analisado', 'check', { id: row.id })}
        ${U.action('briefing-clear', 'Apagar respostas', 'trash', { id: row.id, className: 'danger' })}</div></section>`
      : `<section class="panel">${U.empty(row.closedAt ? 'O link foi encerrado sem resposta.' : status === 'Expirado' ? 'O prazo de resposta terminou.' : 'Aguardando as respostas do cliente.',
        row.closedAt ? 'Reabra o link para receber as respostas.' : 'Reenvie o link ou confira as perguntas que o cliente vai ver.', 'hourglass',
        `<div class="toolbar">${row.closedAt ? U.action('briefing-reopen', 'Reabrir link', 'refresh', { id: row.id }) : U.action('briefing-share', 'Enviar link', 'send', { id: row.id, className: 'primary' })}
          <a class="button" href="${esc(linkFor(row))}&amp;preview=1" target="_blank" rel="noopener">${U.icon('eye', 17)}<span>Ver perguntas</span></a></div>`)}</section>`;
    const notice = loadError ? `<p class="notice-line" role="status">${U.icon('alert', 16)}${esc(loadError)}</p>` : '';
    return U.page(row.title, `<div class="stack">${notice}${summary}${next}${answered ? answersPanel(row, response) : ''}</div>`,
      `${U.action('navigate', 'Briefings', 'left', { value: 'briefings', className: 'ghost' })}
       ${U.action('briefing-edit', 'Editar', 'edit', { id: row.id })}
       ${!answered && !row.closedAt ? U.action('briefing-close', 'Encerrar link', 'archive', { id: row.id, className: 'ghost' }) : ''}
       ${A.canRemove('briefings') ? U.action('briefing-delete', 'Excluir', 'trash', { id: row.id, className: 'danger' }) : ''}`);
  }

  function clientPanel(client) {
    ensure();
    const rows = D.forClient(db, db.briefings, client.id).sort((a, b) => String(b.sentAt || '').localeCompare(String(a.sentAt || '')));
    return U.panel('Briefings do cliente', table(rows), U.action('briefing-new-for-client', 'Enviar briefing', 'send', { id: client.id }));
  }

  function typeFields(selected) {
    return `<fieldset class="field full choice-group"><legend>Serviços do briefing</legend>
      <div class="choice-grid">${F.TYPES.map(([id, label]) => `<label class="check-field"><input type="checkbox" name="types" value="${id}"${selected.includes(id) ? ' checked' : ''}><span>${esc(label)}</span></label>`).join('')}
      <label class="check-field"><input type="checkbox" data-briefing-all${selected.length === ALL.length ? ' checked' : ''}><span>Completo (todos)</span></label></div>
      <small>Um único link reúne todos os serviços marcados. A parte “Sobre a empresa” aparece uma vez.</small></fieldset>`;
  }

  function editor(id, { types = [], clientId = '' } = {}) {
    const item = record(id) || {};
    const editing = Boolean(id);
    const selected = editing ? typesOf(item) : types;
    const selectedClient = editing ? A.availableClientId(item.clientId) : A.availableClientId(clientId);
    const deadline = item.expiresAt || D.shift(D.nowDay(), 7);
    let resultId = item.id;
    const form = U.form({
      title: editing ? 'Editar briefing' : 'Novo briefing',
      detail: editing ? '' : 'O cliente recebe um link para responder pelo celular ou computador, sem precisar de conta.',
      submit: editing ? 'Salvar' : 'Gerar link',
      fields: (editing ? `<p class="field full muted">Serviços: ${esc(F.typesLabel(selected))}</p>` : typeFields(selected))
        + U.input('Cliente', 'clientId', { choices: A.clientChoices(), value: selectedClient, optional: true })
        + U.input('Cliente sem cadastro', 'clientName', { value: selectedClient ? '' : item.client || '', optional: true, hint: 'Use quando o cliente ainda não estiver cadastrado.' })
        + U.input('Projeto', 'projectId', { choices: A.projectChoices(selectedClient), value: item.projectId, optional: true })
        + U.input('Prazo para resposta', 'expiresAt', { type: 'date', value: deadline, min: editing ? '' : D.nowDay() })
        + U.input('Título', 'title', { value: item.title, optional: true, span: true, hint: 'Se ficar em branco, o título usa os serviços e o nome do cliente.' })
        + U.input('Mensagem para o cliente', 'message', { type: 'textarea', value: item.message ?? 'Olá! Este questionário ajuda a gente a entender o seu negócio antes de começar. Leva uns 10 minutos e você pode voltar depois: as respostas ficam salvas neste aparelho até o envio.', optional: true, span: true })
        + U.input('Responsáveis', 'ownerIds', { type: 'multiple', choices: A.owners(), value: D.list(item.ownerIds), optional: true, span: true }),
      save: async (fields, data) => {
        const chosen = editing ? selected : F.normalizeTypes(data.getAll('types'));
        if (!chosen.length) throw new Error('Marque pelo menos um serviço para o briefing.');
        const client = D.find(db.clients, fields.clientId);
        const name = client?.name || fields.clientName.trim();
        if (!name) throw new Error('Escolha um cliente ou informe o nome da empresa.');
        A.validateProject(fields.projectId, client?.id || '');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fields.expiresAt)) throw new Error('Informe o prazo para resposta.');
        if (!editing && fields.expiresAt < D.nowDay()) throw new Error('O prazo para resposta precisa ser hoje ou uma data futura.');
        const title = (fields.title.trim() || `${F.typesLabel(chosen)} · ${name}`).slice(0, 160);
        const message = String(fields.message || '').trim().slice(0, 1200);
        const now = new Date().toISOString();
        const token = item.token || F.newToken();
        const link = { title, clientName: name.slice(0, 160), types: chosen.join(','), status: item.closedAt ? 'closed' : 'open', message, createdAt: item.createdAt || now,
          expiresAt: fields.expiresAt, expiresAtMs: Date.parse(`${fields.expiresAt}T23:59:59-03:00`) };
        await S.publishBriefing(token, link);
        resultId = item.id || D.rowId();
        try {
          await A.save(next => {
            const row = editing ? D.editable(next.briefings, id) : { id: resultId, token, types: chosen, createdAt: now, sentAt: now, createdBy: A.actor() };
            Object.assign(row, { title, clientId: client?.id || '', client: name, projectId: fields.projectId || '', expiresAt: fields.expiresAt, message, ownerIds: data.getAll('ownerIds') });
            if (!editing) next.briefings.push(row);
            A.log(next, `${editing ? 'Atualizou' : 'Enviou'} o briefing ${title}`, 'briefing-open', row.id);
          }, { message: editing ? 'Briefing atualizado.' : 'Link do briefing gerado.' });
        } catch (error) {
          if (!editing) S.removeBriefingPublic(token).catch(() => { /* O link sem registro não aparece para a equipe. */ });
          throw error;
        }
      },
      after: () => { A.go('briefings', resultId); if (!editing) share(resultId); }
    });
    const all = form.querySelector('[data-briefing-all]');
    const boxes = [...form.querySelectorAll('input[name="types"]')];
    all?.addEventListener('change', () => boxes.forEach(box => { box.checked = all.checked; }));
    boxes.forEach(box => box.addEventListener('change', () => { if (all) all.checked = boxes.every(item => item.checked); }));
    form.elements.clientId.addEventListener('change', () => {
      form.elements.projectId.innerHTML = U.options(A.projectChoices(form.elements.clientId.value), '');
      form.elements.clientName.closest('.field').hidden = Boolean(form.elements.clientId.value);
    });
    form.elements.clientName.closest('.field').hidden = Boolean(selectedClient);
    if (!editing && !selected.length) boxes[0]?.focus();
  }

  function share(id) {
    const row = record(id);
    if (!row) return;
    const url = linkFor(row);
    const client = D.clientOf(db, row);
    const greeting = `Olá${client?.contact ? `, ${client.contact.split(' ')[0]}` : ''}! Preparamos o briefing de ${F.typesLabel(typesOf(row)).toLowerCase()} da ${row.client || 'sua empresa'}. Você responde por este link${row.expiresAt ? ` até ${prettyDate(row.expiresAt)}` : ''}: ${url}`;
    const phone = String(client?.phone || '').replace(/\D/g, '');
    const whatsapp = `https://wa.me/${phone ? (phone.length <= 11 ? `55${phone}` : phone) : ''}?text=${encodeURIComponent(greeting)}`;
    const mail = `mailto:${encodeURIComponent(client?.email || '')}?subject=${encodeURIComponent(`Briefing · ${row.title}`)}&body=${encodeURIComponent(greeting)}`;
    U.detail('Enviar briefing', `<div class="stack share-panel">
      <p class="muted">Mande o link para o cliente. Assim que ele responder, o status muda para Respondido e as respostas aparecem no briefing.</p>
      <label class="field"><span>Link do briefing</span><span class="copy-field"><input readonly value="${esc(url)}" data-copy-source>${U.action('briefing-copy-link', 'Copiar link', 'copy', { id: row.id, className: 'primary' })}</span></label>
      <div class="share-actions">
        <a class="button" href="${esc(whatsapp)}" target="_blank" rel="noopener">${U.icon('whatsapp', 17)}<span>WhatsApp</span></a>
        <a class="button" href="${esc(mail)}">${U.icon('mail', 17)}<span>E-mail</span></a>
        <a class="button ghost" href="${esc(url)}&amp;preview=1" target="_blank" rel="noopener">${U.icon('eye', 17)}<span>Ver como o cliente</span></a></div>
      ${S.local ? '<p class="notice-line">' + U.icon('alert', 16) + 'No workspace local, o link funciona só neste navegador. Para o cliente responder de outro aparelho, use o workspace conectado.</p>' : ''}
      <label class="field"><span>Mensagem sugerida</span><textarea readonly rows="4">${esc(greeting)}</textarea></label></div>`, { drawer: false });
  }

  async function copy(text, input) {
    try { await navigator.clipboard.writeText(text); }
    catch (_) {
      if (!input) throw new Error('Não foi possível copiar. Selecione o texto e copie manualmente.');
      input.select();
      if (!document.execCommand('copy')) throw new Error('Não foi possível copiar. Selecione o link e copie manualmente.');
    }
  }

  function requireAnswer(id) {
    const row = record(id);
    const response = responseOf(row);
    if (!row || !response?.answers) throw new Error('Este briefing ainda não tem respostas.');
    return { row, response };
  }

  async function createProject(id) {
    const { row, response } = requireAnswer(id);
    if (D.find(db.projects, row.projectId)) throw new Error('Este briefing já tem um projeto vinculado.');
    const types = typesOf(row);
    const name = `${F.typesLabel(types)} · ${clientLabel(row)}`.slice(0, 160);
    if (D.active(db.projects).some(project => String(project.clientId || '') === String(row.clientId || '') && D.norm(project.name) === D.norm(name))) throw new Error('Já existe um projeto deste cliente com este nome.');
    if (!await U.confirm('Criar projeto?', `Será criado o projeto “${name}” com as respostas do briefing no escopo.`, 'Criar projeto')) return;
    const projectId = D.uid();
    await A.save(data => {
      const current = D.editable(data.briefings, id);
      const client = D.find(data.clients, current.clientId);
      data.projects.push({ id: projectId, name, clientId: client && !client.archivedAt ? client.id : '', category: projectCategory(types), status: '', priority: 'Normal',
        startDate: D.nowDay(), endDate: '', ownerIds: D.list(current.ownerIds), description: F.asText(types, response.answers).slice(0, 6000), briefingId: current.id,
        createdAt: new Date().toISOString(), deliverables: [], files: [], milestones: [], approvals: [] });
      current.projectId = projectId;
      A.log(data, `Criou o projeto ${name} a partir do briefing`, 'project-open', projectId);
    }, { message: 'Projeto criado.' });
    A.go('projects', projectId);
  }

  async function createDemands(id) {
    const { row } = requireAnswer(id);
    const plan = typesOf(row).flatMap(type => starterDemands[type].map(([title, category, days]) => ({ title, category, days })));
    if (!await U.confirm('Criar demandas iniciais?', `Serão criadas ${plan.length} demandas pendentes para ${clientLabel(row)}: ${plan.map(item => item.title).join('; ')}.`, 'Criar demandas')) return;
    await A.save(data => {
      const current = D.editable(data.briefings, id);
      const client = D.find(data.clients, current.clientId);
      const project = D.find(data.projects, current.projectId);
      for (const item of plan) {
        const demand = { id: D.rowId(), title: item.title, clientId: client?.id || '', client: client?.name || current.client || '', projectId: project && !project.archivedAt ? project.id : '',
          category: item.category, priority: 'Normal', status: 'Pendente', date: D.shift(D.nowDay(), item.days), time: '', ownerIds: D.list(current.ownerIds), briefingId: current.id,
          notes: `Criada a partir do briefing “${current.title}”. Consulte as respostas do cliente em Briefings.`, createdAt: new Date().toISOString(), checklist: [] };
        BowDemands.history(demand, 'Criou a demanda a partir do briefing');
        data.services.push(demand);
        A.log(data, `Criou ${demand.title} a partir do briefing`, 'demand-open', demand.id);
      }
    }, { message: `${plan.length} demandas criadas.` });
  }

  A.register('briefings', route => route.id ? detail(route) : listPage());
  A.handle('briefing-open', id => { document.querySelector('#recordDialog').close(); A.go('briefings', id); });
  A.handle('briefing-new', (_, value) => editor(null, { types: value === 'all' ? ALL : value ? [value] : [] }));
  A.handle('briefing-new-for-client', id => editor(null, { clientId: id }));
  A.handle('briefing-edit', id => editor(id));
  A.handle('briefing-share', id => share(id));
  A.handle('briefing-copy-link', async (id, _, button) => {
    const row = record(id);
    if (!row) throw new Error('Este briefing não está mais disponível.');
    await copy(linkFor(row), button.closest('.copy-field')?.querySelector('input'));
    A.toast('Link copiado.');
  });
  A.handle('briefing-copy', async id => {
    const { row, response } = requireAnswer(id);
    await copy(`${row.title}\n\n${F.asText(typesOf(row), response.answers)}`);
    A.toast('Respostas copiadas.');
  });
  A.handle('briefing-review', id => A.save(data => {
    const row = D.editable(data.briefings, id);
    if (row.reviewedAt) delete row.reviewedAt; else row.reviewedAt = new Date().toISOString();
    A.log(data, `${row.reviewedAt ? 'Concluiu a análise' : 'Reabriu a análise'} do briefing ${row.title}`, 'briefing-open', row.id);
  }, { message: 'Briefing atualizado.' }));
  A.handle('briefing-close', async id => {
    const row = record(id);
    if (!row) throw new Error('Este briefing não está mais disponível.');
    if (!await U.confirm('Encerrar o link?', 'O cliente não poderá mais enviar respostas por este link. Você pode reabrir depois.', 'Encerrar link')) return;
    await S.closeBriefing(row.token, 'closed');
    await A.save(data => { const current = D.editable(data.briefings, id); current.closedAt = new Date().toISOString(); A.log(data, `Encerrou o link do briefing ${current.title}`, 'briefing-open', id); }, { message: 'Link encerrado.' });
  });
  A.handle('briefing-reopen', async id => {
    const row = record(id);
    if (!row) throw new Error('Este briefing não está mais disponível.');
    if (row.expiresAt && row.expiresAt < D.nowDay()) { editor(id); A.toast('Escolha um novo prazo para reabrir o link.', true); return; }
    await S.closeBriefing(row.token, 'open');
    await A.save(data => { const current = D.editable(data.briefings, id); delete current.closedAt; A.log(data, `Reabriu o link do briefing ${current.title}`, 'briefing-open', id); }, { message: 'Link reaberto.' });
  });
  A.handle('briefing-delete', async (id, _, button) => {
    const row = record(id);
    if (!row) throw new Error('Este briefing não está mais disponível.');
    const removed = await A.confirmDeletion(row.title, data => {
      D.removeRecord(data, 'briefings', id);
      A.log(data, `Excluiu o briefing ${row.title}`, '', '');
    }, { button, impact: 'O link deixará de funcionar e as respostas do cliente serão apagadas. Projetos e demandas criados a partir dele continuam no workspace.' });
    if (!removed) return;
    await S.removeBriefingPublic(row.token).catch(() => A.toast('O briefing foi excluído, mas o link público não pôde ser removido agora.', true));
    if (responses) delete responses[row.token];
    if (A.route.view === 'briefings' && A.route.id) A.go('briefings'); else A.refresh();
  });
  // Apaga só a resposta do cliente: o link volta a aceitar uma nova resposta.
  A.handle('briefing-clear', async id => {
    const row = record(id);
    if (!row) throw new Error('Este briefing não está mais disponível.');
    if (!await U.confirm('Apagar as respostas?', `As respostas enviadas por ${clientLabel(row)} serão apagadas e o link volta a aceitar uma nova resposta. Projetos e demandas já criados continuam no workspace.`, 'Apagar respostas')) return;
    const expiresAt = row.expiresAt && row.expiresAt >= D.nowDay() ? row.expiresAt : D.shift(D.nowDay(), 7);
    await S.removeBriefingResponse(row.token);
    if (responses) delete responses[row.token];
    await S.publishBriefing(row.token, { title: row.title, clientName: String(row.client || clientLabel(row)).slice(0, 160), types: typesOf(row).join(','), status: 'open',
      message: row.message || '', createdAt: row.createdAt || new Date().toISOString(), expiresAt, expiresAtMs: Date.parse(`${expiresAt}T23:59:59-03:00`) });
    await A.save(data => {
      const current = D.editable(data.briefings, id);
      delete current.respondedAt; delete current.reviewedAt; delete current.closedAt;
      current.expiresAt = expiresAt;
      A.log(data, `Apagou as respostas do briefing ${current.title}`, 'briefing-open', id);
    }, { message: 'Respostas apagadas. O link aceita uma nova resposta.' });
  });
  A.handle('briefing-project', createProject);
  A.handle('briefing-demands', createDemands);
  A.handle('briefing-refresh', () => ensure(true));

  const root = document.querySelector('#view');
  root.addEventListener('input', event => {
    const filter = event.target.dataset.briefingFilter;
    if (filter) { A.setPref(filter, event.target.value); A.refresh(); }
  });
  window.addEventListener('bow:workspace-ready', () => ensure(true));
  window.addEventListener('bow:logout', () => { responses = null; loadedAt = 0; loadError = ''; });

  return { clientPanel, awaitingReview, ensure, typesOf, responseOf };
})();
