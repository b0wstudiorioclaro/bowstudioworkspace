'use strict';

const BowDemands = (() => {
  const A = BowApp, D = BowDomain, U = UI;
  const categories = ['Social Media','Tráfego Pago','Identidade Visual','Website','Edição de vídeo','Revisão','Ajuste','Interna','Outro'];
  const modes = [['list','Lista','list'],['board','Kanban','board'],['calendar','Calendário','calendar']];
  const preference = 'demand-collapsed';
  const selected = new Set();
  const type = 'application/x-bow-demand';
  const row = id => D.find(db.services,id);
  let dialogId = '';
  const clientName = item => D.clientOf(db,item)?.name || item.client || 'Interna';
  const sorted = items => [...items].sort((a,b) =>
    (a.date || '9999-12-31').localeCompare(b.date || '9999-12-31') || (a.time || '').localeCompare(b.time || ''));
  const demandCategories = item => [...new Set([...categories, ...D.active(db.services).map(row => row.category), item.category].filter(Boolean))];
  const history = (item, text) => {
    item.history = [...D.list(item.history), A.entry(text, 'demand-open', item.id)];
  };
  function select(data,id) {
    const record = D.find(data.services,id);
    if (!record || record.archivedAt) throw new Error('Demanda indisponível.');
    return record;
  }
  function editor(id, preset = {}) {
    const item = row(id) || {};
    const clientId = D.clientOf(db,item)?.id || preset.clientId || '';
    const editorial = preset.social || item.editorial;
    const tags = demandCategories(item);
    const templates = D.active(db.templates).filter(template => template.kind === 'demand');
    const format = item.editorial?.type || D.CONTENT_TYPES.find(value => D.norm(item.contentType).startsWith(D.norm(value))) || 'Feed';
    const groupChoices = projectId => [['','Sem entregável'], ...D.active(D.find(db.projects,projectId)?.deliverables).map(delivery => [delivery.id,delivery.title])];
    const form = U.form({
      title: id ? 'Editar demanda' : editorial ? 'Planejar conteúdo' : 'Nova demanda',
      actions: id ? U.action('demand-delete','Excluir demanda','trash',{id,className:'danger'}) : '',
      fields: U.input('Título','title',{ value:item.title,span:true })
        + U.input('Cliente','clientId',{ choices:A.clientChoices(),value:clientId,optional:true })
        + U.input('Categoria','category',{ choices:tags,value:item.category || (editorial ? 'Social Media' : 'Interna') })
        + U.input('Projeto','projectId',{ choices:A.projectChoices(clientId),value:item.projectId || preset.projectId,optional:true })
        + U.input('Entregável','deliverableId',{ choices:groupChoices(item.projectId || preset.projectId),value:item.deliverableId,optional:true })
        + U.input('Responsáveis','ownerIds',{ type:'multiple',choices:A.owners(),value:D.getOwners(item),optional:true,span:true })
        + U.input('Prioridade','priority',{ choices:D.PRIORITIES,value:item.priority || 'Normal' })
        + U.input('Status','status',{ choices:[...D.STATUSES, ...(item.status === 'Cancelado' ? ['Cancelado'] : [])],value:D.status(item) })
        + U.input('Prazo','date',{ type:'date',value:item.date || preset.date || '',optional:true })
        + U.input('Horário','time',{ type:'time',value:item.time,optional:true })
        + U.input('Briefing','notes',{ type:'textarea',value:item.notes,span:true,optional:true })
        + (editorial ? U.input('Formato','contentType',{ choices:D.CONTENT_TYPES,value:format }) : '')
        + U.input('Anexo de mídia','media',{ type:'file',accept:'image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm',optional:true,hint:item.mediaData ? 'Anexo atual preservado.' : 'Até 7 MB.' })
        + U.input('Link de referência','reference',{ type:'url',value:item.reference || item.mediaUrl,span:true,optional:true })
        + (!id && templates.length ? U.input('Modelo','template',{ choices:[['','Começar do zero'], ...templates.map(template => [template.id,template.name])],optional:true }) : '')
        + (!id ? U.input('Repetições semanais','repeat',{ type:'number',min:1,max:24,step:1,value:1,hint:'Inclui a primeira demanda.' }) : ''),
      save: async (fields,data) => {
        const title = fields.title.trim();
        if (!title) throw new Error('Informe o título da demanda.');
        if (fields.time && !fields.date) throw new Error('Informe o prazo junto com o horário.');
        A.validateProject(fields.projectId,fields.clientId);
        const reference = safeUrl(fields.reference);
        if (fields.reference && !reference) throw new Error('Informe um link http ou https.');
        if (fields.media?.size && !/^(image\/(?:png|jpeg|webp|gif)|video\/(?:mp4|webm))$/i.test(fields.media.type)) throw new Error('Selecione uma imagem ou um vídeo compatível.');
        const media = fields.media?.size ? await processMediaFile(fields.media) : null;
        if (media && typeof media.data !== 'string') throw new Error('Anexo inválido.');
        const repeat = id ? 1 : Number(fields.repeat || 1);
        if (repeat > 1 && !fields.date) throw new Error('Defina um prazo para criar repetições semanais.');
        const template = D.find(db.templates,fields.template);
        await A.save(next => {
          const existing = id && select(next,id);
          const ownerIds = data.getAll('ownerIds');
          const client = D.find(next.clients,fields.clientId);
          for (let i=0; i<repeat; i++) {
            const record = existing || { id:D.rowId(),createdAt:new Date().toISOString() };
            const statusChanged = existing && D.status(existing) !== fields.status;
            const previous = D.status(record);
            Object.assign(record, {
              title, clientId:client?.id || '', client:client?.name || (!fields.clientId ? item.clientId ? '' : item.client || '' : ''), projectId:fields.projectId,
              deliverableId:fields.deliverableId, category:fields.category, ownerIds, responsiblePartnerId:ownerIds[0]?.startsWith('p-') ? ownerIds[0].slice(2) : '', priority:fields.priority, status:fields.status,
              date:i ? D.shift(fields.date,i * 7) : fields.date,time:fields.time,notes:fields.notes || template?.notes || '',reference
            });
            if (media) Object.assign(record,{mediaData:media.data,mediaType:media.type});
            if (editorial) {
              record.contentType = fields.contentType;
              record.editorial = { ...(record.editorial || { stage:'Planejamento' }), type:fields.contentType };
            }
            if (!existing) {
              record.checklist = D.list(template?.checklist).map(title => ({ id:D.uid(),title,done:false }));
              next.services.push(record);
            }
            history(record,statusChanged ? `${previous} → ${fields.status}` : existing ? 'Editou a demanda' : 'Criou a demanda');
            A.log(next,`${existing ? 'Atualizou' : 'Criou'} ${title}`,'demand-open',record.id);
          }
        },{message:repeat > 1 ? `${repeat} demandas criadas.` : 'Demanda salva.'});
      },
      after: () => { if (id) open(id); }
    });
    function projectOptions() {
      form.elements.projectId.innerHTML = U.options(A.projectChoices(form.elements.clientId.value), '');
      deliverableOptions();
    }
    function deliverableOptions() { form.elements.deliverableId.innerHTML = U.options(groupChoices(form.elements.projectId.value), ''); }
    form.elements.clientId.addEventListener('change',projectOptions);
    form.elements.projectId.addEventListener('change',deliverableOptions);
    form.elements.template?.addEventListener('change',() => {
      const preset = D.find(db.templates,form.elements.template.value);
      if (preset) { form.elements.title.value = preset.name; form.elements.category.value = preset.category; form.elements.notes.value = preset.notes || ''; }
    });
  }

  async function changeStatuses(ids, nextStatus) {
    if (!D.STATUSES.includes(nextStatus)) return;
    const toChange = ids.filter(id => { const item = row(id); return item && !item.archivedAt && D.status(item) !== nextStatus; });
    if (!toChange.length) return;
    await A.save(data => {
      for (const id of toChange) {
        const item = select(data,id), old = D.status(item);
        item.status = nextStatus;
        history(item,`${old} → ${nextStatus}`);
        A.log(data,`${item.title} · ${nextStatus}`,'demand-open',item.id);
      }
    },{optimistic:true,render:renderStatusChange,message:toChange.length > 1 ? `${toChange.length} demandas atualizadas.` : `Status alterado para ${nextStatus.toLowerCase()}.`});
  }

  const demandHistory = item => BowDashboard.activityList([...D.list(item.history)].reverse().map(entry => ({...entry,target:''})));
  const lateBadge = item => D.overdue(item) ? U.badge('Atrasado') : '';
  const fragment = html => {
    const template = document.createElement('template');
    template.innerHTML = html;
    return template.content;
  };
  function patchEntry(entry, next) {
    for (const [index, cell] of [...entry.children].entries()) {
      const replacement = next.children[index];
      const control = cell.matches('.status-select') ? cell : cell.querySelector('.status-select');
      if (control) U.updateStatusSelect(control, replacement.matches('.status-select') ? replacement : replacement.querySelector('.status-select'));
      else if (!cell.querySelector('[data-select-demand]') && !cell.isEqualNode(replacement)) cell.replaceWith(replacement.cloneNode(true));
    }
  }
  function patchEntries(container, next, existing) {
    let cursor = container.firstElementChild;
    for (const item of [...next.children]) {
      const id = item.querySelector('[data-status]').dataset.status;
      const entry = existing.get(id);
      if (entry) patchEntry(entry, item);
      const element = entry || item;
      if (element !== cursor) container.insertBefore(element, cursor);
      cursor = element.nextElementSibling;
    }
    while (cursor) {
      const stale = cursor;
      cursor = cursor.nextElementSibling;
      stale.remove();
    }
  }
  function renderStatusChange(_, settled) {
    const detail = document.querySelector('#recordDialog[open] [data-demand-detail]');
    const item = detail && row(dialogId);
    if (item) {
      U.updateStatusSelect(detail.querySelector('.status-select'), fragment(U.statusSelect(item)).firstElementChild);
      detail.querySelector('[data-demand-late]').innerHTML = lateBadge(item);
      detail.querySelector('[data-demand-history]').innerHTML = demandHistory(item);
    }
    const region = document.querySelector('#view [data-demand-results]');
    if (!region) { A.refresh('', Boolean(settled)); return; }
    const mode = region.dataset.demandResults;
    const next = fragment(results(filtered(), mode));
    const focus = document.activeElement;
    const hadFocus = region.contains(focus);
    const board = region.querySelector('.kanban');
    const isList = mode === 'list';
    const nextBoard = next.querySelector('.kanban');
    if (mode === 'board') document.querySelector('.demand-fold-actions').hidden = !nextBoard;
    if (isList || (board && nextBoard && board.children.length === nextBoard.children.length)) {
      const selector = isList ? 'tbody' : '[data-lane-cards]';
      const currentGroups = region.querySelectorAll(isList ? '.record-groups > section' : '.lane');
      const nextGroups = next.querySelectorAll(isList ? '.record-groups > section' : '.lane');
      const existing = new Map([...region.querySelectorAll(`${selector} [data-status]`)].map(control => [
        control.dataset.status, control.closest(isList ? 'tr' : '.kanban-card')
      ]));
      for (const [index, group] of [...currentGroups].entries()) {
        const nextGroup = nextGroups[index];
        group.querySelector('[data-record-count]').textContent = nextGroup.querySelector('[data-record-count]').textContent;
        const entries = group.querySelector(selector), nextEntries = nextGroup.querySelector(selector);
        if (!entries || !nextEntries) {
          const body = group.querySelector('.table-panel');
          const nextBody = nextGroup.querySelector('.table-panel');
          if (!body.isEqualNode(nextBody)) {
            const replacement = nextBody.cloneNode(true);
            if (nextEntries) {
              const newEntries = replacement.querySelector(selector);
              newEntries.replaceChildren();
              patchEntries(newEntries, nextEntries, existing);
            }
            body.replaceWith(replacement);
          }
          continue;
        }
        if (isList) group.querySelector('[data-select-group]').dataset.selectGroup = nextGroup.querySelector('[data-select-group]').dataset.selectGroup;
        patchEntries(entries, nextEntries, existing);
      }
    } else if (!region.firstElementChild.isEqualNode(next.firstElementChild)) region.replaceChildren(next);
    if (hadFocus && document.activeElement !== focus) {
      const collapsed = focus.closest('.record-fold.is-collapsed');
      const fallback = collapsed?.querySelector('.record-toggle') || region.querySelector('.record-toggle') || document.querySelector('[data-focus="demand-status"]');
      (focus.isConnected && !collapsed ? focus : fallback)?.focus({preventScroll:true});
    }
    pruneSelection();
    paintSelection();
    if (settled) A.refreshIndicators();
  }

  function media(item) {
    const url = safeImage(item.mediaData || item.mediaUrl);
    const video = /^data:video\/(?:mp4|webm);base64,[A-Za-z0-9+/=]+$/i.test(item.mediaData || '') ? item.mediaData : /(?:mp4|webm)/i.test(item.mediaType || '') ? safeUrl(item.mediaUrl) : '';
    if (video) return `<video class="demand-media" controls preload="metadata" aria-label="Vídeo anexado" src="${esc(video)}"></video>`;
    return url ? `<a href="${esc(url)}" download="imagem-demanda" target="_blank" rel="noopener noreferrer"><img class="demand-media" src="${esc(url)}" alt="Imagem anexada à demanda"></a>` : '';
  }
  function open(id) {
    const item = row(id);
    if (!item || item.archivedAt) throw new Error('Esta demanda não está disponível.');
    dialogId = String(id);
    const prj = D.find(db.projects,item.projectId);
    const attached = safeUrl(item.reference);
    const checklist = D.list(item.checklist);
    const comments = D.list(item.comments);
    U.detail(item.title, `<div class="stack" data-demand-detail>
      <div class="between"><div>${U.statusSelect(item)} <span data-demand-late>${lateBadge(item)}</span></div><span class="muted">${prettyDate(item.date)}${item.time ? ` · ${esc(item.time)}` : ''}</span></div>
      <dl class="record-meta"><div><dt>Cliente</dt><dd>${esc(clientName(item))}</dd></div><div><dt>Categoria</dt><dd>${esc(item.category || '—')}</dd></div><div><dt>Prioridade</dt><dd>${esc(item.priority || 'Normal')}</dd></div><div><dt>Responsáveis</dt><dd>${A.ownerStack(D.getOwners(item))}</dd></div>
        ${prj ? `<div><dt>Projeto</dt><dd>${U.link('project-open',prj.name,prj.id)}</dd></div>` : ''}</dl>
      ${item.notes ? `<section class="panel stack"><h3>Briefing</h3><p class="multiline">${esc(item.notes)}</p></section>` : ''}
      ${item.mediaData || item.mediaUrl || attached ? `<section class="panel stack"><h3>Anexos</h3>${media(item)}${attached ? `<a class="text-button" href="${esc(attached)}" target="_blank" rel="noopener noreferrer">Abrir referência</a>` : ''}</section>` : ''}
      <section class="panel stack"><div class="between"><h3>Checklist</h3>${U.action('demand-check-add','Novo item','plus',{id})}</div>
        ${checklist.length ? `<ul class="row-list">${checklist.map(check => `<li><label class="check-field"><input type="checkbox" data-demand-check="${esc(id)}" data-value="${esc(check.id)}" ${check.done ? 'checked' : ''}><span>${esc(check.title)}</span></label></li>`).join('')}</ul>` : '<p class="muted">Nenhum item de checklist.</p>'}</section>
      <section class="panel stack"><div class="between"><h3>Comentários</h3>${U.action('demand-comment','Comentar','note',{id})}</div>
        ${comments.length ? `<ul class="row-list">${comments.map(comment => `<li><div class="row-copy"><strong>${esc(comment.actor)}</strong><p class="multiline">${esc(comment.text)}</p></div><time class="dim" datetime="${esc(comment.time)}">${prettyDate(comment.time?.slice(0,10))}</time></li>`).join('')}</ul>` : '<p class="muted">Nenhum comentário.</p>'}</section>
      <section class="panel stack"><h3>Histórico</h3><div data-demand-history>${demandHistory(item)}</div></section>
      <div class="toolbar">${U.action('demand-template','Salvar como modelo','layers',{id})}</div>
      <section class="panel stack"><h3>Agentes</h3><div class="toolbar">
        ${U.action('agents-demand','Gerar briefing','sparkles',{id,value:'briefing'})}
        ${U.action('agents-demand','Sugerir checklist','check',{id,value:'checklist'})}
        ${U.action('agents-demand','Escrever legenda','note',{id,value:'caption'})}
      </div></section></div>`,
    { header:U.action('demand-edit','Editar demanda','edit',{id,iconOnly:true})
        + U.action('demand-delete','Excluir demanda','trash',{id,className:'danger'}), onClose:() => { dialogId = ''; } });
  }
  function editText(id, comment) {
    const source = row(id);
    if (!source) return;
    U.form({
      title:comment ? 'Adicionar comentário' : 'Novo item de checklist',
      fields:U.input(comment ? 'Comentário' : 'Item','text',{ type:comment ? 'textarea' : 'text',span:true }),
      save:async fields => {
        const text = fields.text.trim();
        if (!text) throw new Error('Preencha o campo.');
        await A.save(data => {
          const item = select(data,id);
          if (comment) item.comments = [...D.list(item.comments),A.entry(text,'',id)];
          else item.checklist = [...D.list(item.checklist),{ id:D.uid(),title:text,done:false }];
          history(item,comment ? 'Adicionou um comentário' : `Adicionou “${text}” ao checklist`);
        });
      },
      after:() => open(id)
    });
  }

  function filters() {
    const { group, ...criteria } = A.pref('demand-filters',{});
    if (!A.availableClientId(criteria.clientId)) delete criteria.clientId;
    const owner = D.find(db.team,criteria.owner);
    if (!owner || owner.archivedAt) delete criteria.owner;
    return criteria;
  }
  function updateFilter(name,value) {
    selected.clear();
    A.setPref('demand-filters',{...filters(),[name]:value});
    A.refresh();
  }
  function filtered() {
    const f = filters();
    return sorted(D.active(db.services).filter(item => {
      if (f.query && !D.norm([item.title,item.notes,clientName(item)].join(' ')).includes(D.norm(f.query))) return false;
      if (f.clientId && String(D.clientOf(db,item)?.id || '') !== f.clientId) return false;
      if (f.owner && !D.getOwners(item).includes(f.owner)) return false;
      if (f.category && item.category !== f.category) return false;
      if (f.priority && (item.priority || 'Normal') !== f.priority) return false;
      if (f.from && (!item.date || item.date < f.from)) return false;
      if (f.to && (!item.date || item.date > f.to)) return false;
      if (f.status && D.status(item) !== f.status) return false;
      if (f.scope === 'late' && !D.overdue(item)) return false;
      return f.scope !== 'open' || D.isOpen(item);
    }));
  }
  const selectFilter = (name,label,values,value) => `<label class="field"><span>${label}</span><select data-demand-filter="${name}" data-focus="demand-${name}">${U.options(values,value || '')}</select></label>`;
  function filtersHtml() {
    const f = filters();
    return `<div class="filter-bar"><label class="field filter-search"><span>Buscar demanda</span><input type="text" data-demand-filter="query" data-focus="demand-query" value="${esc(f.query || '')}"></label>
      ${selectFilter('status','Status',[['','Todos'],...D.STATUSES,'Cancelado'],f.status)}${selectFilter('clientId','Cliente',[['','Todos'],...A.clientChoices().slice(1)],f.clientId)}
      ${selectFilter('scope','Situação',[['','Todas'],['open','Abertas'],['late','Atrasadas']],f.scope)}
      <details class="extended-filters" ${A.pref('demand-more',false) ? 'open' : ''}><summary class="button">${U.icon('funnel',16)}<span>Mais filtros</span></summary>
        <div class="filter-dropdown">${selectFilter('owner','Responsável',[['','Todos'],...A.owners()],f.owner)}${selectFilter('category','Categoria',[['','Todas'],...demandCategories({})],f.category)}
        ${selectFilter('priority','Prioridade',[['','Todas'],...D.PRIORITIES],f.priority)}
        <label class="field"><span>De</span><input type="date" data-demand-filter="from" value="${esc(f.from || '')}"></label><label class="field"><span>Até</span><input type="date" data-demand-filter="to" value="${esc(f.to || '')}"></label></div></details>
      ${Object.values(f).some(Boolean) ? U.action('demand-reset','Limpar filtros','close',{className:'ghost'}) : ''}</div>`;
  }
  function block(items, title) {
    const values = items.map(item => [
      `<input type="checkbox" data-select-demand="${esc(item.id)}" aria-label="Selecionar ${esc(item.title)}" ${selected.has(String(item.id)) ? 'checked' : ''}>`,
      U.link('demand-open',item.title,item.id,item.category || 'Sem categoria'),esc(clientName(item)), A.ownerStack(D.getOwners(item)),esc(item.priority || 'Normal'),
      `<div>${prettyDate(item.date)}${item.time ? ` <small>${esc(item.time)}</small>` : ''}${D.overdue(item) ? `<div>${U.badge('Atrasado')}</div>` : ''}</div>`,U.statusSelect(item),
      U.action('demand-delete',`Excluir demanda ${item.title}`,'trash',{id:item.id,iconOnly:true,className:'ghost'})
    ]);
    const check = `<input type="checkbox" data-select-group="${esc(items.map(item => item.id).join(','))}" aria-label="Selecionar demandas desta lista" ${items.every(item => selected.has(String(item.id))) ? 'checked' : ''}>`;
    return U.table([check,'Demanda','Cliente','Responsáveis','Prioridade','Prazo','Status','Ações'],values,U.empty('Nenhuma demanda neste bloco.','','tasks'),title);
  }
  function board(items) {
    const statuses = [...D.STATUSES,...(items.some(item => item.status === 'Cancelado') ? ['Cancelado'] : [])];
    return `<div class="kanban" role="region" aria-label="Kanban de demandas" tabindex="0">${statuses.map(status => {
      const rows = items.filter(item => D.status(item) === status);
      const cards = `<div data-lane-cards>${rows.map(item => `<article class="kanban-card stack" draggable="true" data-drag-demand="${esc(item.id)}"><div>${U.link('demand-open',item.title,item.id,clientName(item))}</div>
          <div class="between"><small>${prettyDate(item.date)}</small>${lateBadge(item)}</div>${U.statusSelect(item)}</article>`).join('')}</div>`;
      return U.recordSection(status,cards,{ id:`demand-lane-${D.norm(status).replaceAll(' ','-')}`,count:rows.length,preference,lane:true,dropStatus:status === 'Cancelado' ? '' : status });
    }).join('')}</div>`;
  }
  function list(items) {
    const groups = filters().status === 'Cancelado' ? [['canceladas','Canceladas',items]] : [
      ['pendentes','Pendentes',items.filter(item=>D.isOpen(item) && item.status !== 'Aguardando material')],
      ['material','Esperando material',items.filter(item=>item.status === 'Aguardando material')],
      ['concluidas','Concluídas',items.filter(item=>item.status === 'Concluído')]
    ];
    return `<div class="stack record-groups">${groups.map(([key,title,rows]) =>
      U.recordSection(title,`<div class="panel table-panel">${block(rows,title)}</div>`,{ id:`demand-list-${key}`,count:rows.length,preference })).join('')}</div>`;
  }
  const results = (items, mode) => mode === 'list' ? list(items) : !items.length ? U.panel('Quadro de demandas',U.empty('Nenhuma demanda nesta seleção.','','tasks',U.action('demand-new','Criar demanda','plus'))) : mode === 'board' ? board(items) : BowCalendar.demandCalendar(items);
  const selectionLabel = () => `${selected.size} ${selected.size === 1 ? 'selecionada' : 'selecionadas'}`;
  function pruneSelection() {
    for (const id of selected) {
      const item = row(id);
      if (!item || item.archivedAt) selected.delete(id);
    }
  }
  function paintSelection() {
    const region = document.querySelector('#view [data-demand-results]');
    const bulk = document.querySelector('#view .bulk-toolbar');
    if (!region || !bulk) return;
    const hadFocus = bulk.contains(document.activeElement);
    bulk.hidden = !selected.size;
    bulk.querySelector('strong').textContent = selectionLabel();
    if (bulk.hidden) {
      bulk.querySelector('select').value = '';
      if (hadFocus) (region.querySelector('.record-fold:not(.is-collapsed) [data-select-demand]') || region.querySelector('.record-toggle') || document.querySelector('[data-focus="demand-status"]'))?.focus({preventScroll:true});
    }
    for (const checkbox of region.querySelectorAll('[data-select-demand]')) checkbox.checked = selected.has(checkbox.dataset.selectDemand);
    for (const checkbox of region.querySelectorAll('[data-select-group]')) {
      const ids = checkbox.dataset.selectGroup.split(',');
      const count = ids.filter(id => selected.has(id)).length;
      checkbox.checked = count === ids.length;
      checkbox.indeterminate = count > 0 && count < ids.length;
    }
  }
  function render() {
    const items = filtered(), mode = A.pref('demand-mode','list');
    pruneSelection();
    const tools = `<div class="toolbar">${U.action('schedule-choose','Cronograma','calendar')}${U.action('demand-new','Nova demanda','plus',{className:'primary'})}</div>`;
    const bulk = `<div class="bulk-toolbar between" ${selected.size ? '' : 'hidden'}><strong role="status">${selectionLabel()}</strong><div class="toolbar"><select id="bulkDemandStatus" class="control" aria-label="Status em lote">${U.options([['','Escolher status'],...D.STATUSES],'')}</select>${U.action('demand-bulk','Aplicar status','check')}${U.action('demand-selection-clear','Limpar seleção','close',{iconOnly:true,className:'ghost'})}</div></div>`;
    const foldActions = mode === 'calendar' ? '' : `<div class="toolbar demand-fold-actions"${mode === 'board' && !items.length ? ' hidden' : ''}>
      ${U.action('demand-fold-all','Recolher tudo',null,{value:'close',className:'ghost'})}${U.action('demand-fold-all','Expandir tudo',null,{value:'open',className:'ghost'})}</div>`;
    return U.page('Demandas',`<div class="stack"><div class="between">${U.tabs('demand-mode',modes,mode,'Exibição das demandas')}${foldActions}</div>${filtersHtml()}${bulk}
      <div data-demand-results="${mode}">${results(items,mode)}</div></div>`,tools);
  }

  function chooseSchedule(clientId, month = '') {
    if (clientId) return scheduleTools(clientId,month);
    U.form({
      title:'Cronograma do cliente',
      fields:U.input('Cliente','clientId',{ choices:A.clientChoices({none:false}),span:true }),
      submit:'Abrir cronograma',
      save:async fields => { if (!fields.clientId) throw new Error('Selecione um cliente.'); scheduleTools(fields.clientId,month); return false; }
    });
  }
  function scheduleTools(clientId,month = '') {
    const client = D.find(db.clients,clientId);
    if (!client) return;
    const available = D.forClient(db,db.projects,clientId);
    const choices = [['','Sem entregável'], ...available.flatMap(project => D.active(project.deliverables).map(delivery => [`${project.id}/${delivery.id}`,`${project.name} · ${delivery.title}`]))];
    U.form({
      title:`Cronograma de ${client.name}`,detail:'Cole uma lista de datas ou uma programação em Markdown para gerar demandas.',
      fields:U.input('Ano de referência','year',{ type:'number',min:1900,max:9999,value:Number(month.slice(0,4)) || new Date().getFullYear() })
        + U.input('Vincular a entregável','group',{ choices,optional:true })
        + U.input('Mensagem com o cronograma','schedule',{ type:'textarea',span:true,optional:true,hint:'Exemplo de linha: Seg 30/11, ter 01/12 · 18h: Stories' })
        + U.action('schedule-pdf','Exportar cronograma em PDF','download',{id:clientId,value:month}),
      submit:'Importar demandas',
      save:async fields => {
        const parsed = BowSchedule.parse(fields.schedule,Number(fields.year),client);
        if (parsed.invalid.length) throw new Error(`Confira datas e horários nas linhas ${parsed.invalid.join(', ')}.`);
        if (!parsed.entries.length) throw new Error(parsed.pending.length ? 'As linhas encontradas dependem de confirmação do expediente.' : 'Cole ao menos uma linha com data e conteúdo.');
        if (parsed.pending.length) {
          const review = parsed.pending.map(item => `${prettyDate(item.date)} ${item.time || ''} · ${item.title}`);
          const summary = ['Estes itens aguardam confirmação de expediente.', ...review].join('\n');
          if (!await U.confirm('Importar datas confirmadas?', summary, 'Importar')) return false;
        }
        const [projectId, deliverableId] = fields.group.split('/');
        let added = 0;
        await A.save(data => {
          const existing = new Set(D.forClient(data,data.services,clientId).map(item => JSON.stringify([item.date,item.time || '',D.norm(item.title)])));
          for (const item of parsed.entries) {
            const key = JSON.stringify([item.date,item.time || '',D.norm(item.title)]);
            if (existing.has(key)) continue;
            existing.add(key);
            const contentType = D.CONTENT_TYPES.find(value => D.norm(item.contentType).startsWith(D.norm(value)));
            data.services.push({ ...item,id:D.rowId(),clientId:client.id,client:client.name,projectId,deliverableId,priority:'Normal',status:'Agendado',
              ...(contentType ? { editorial:{ type:contentType,stage:'Agendamento',scheduledAt:`${item.date}T${item.time || '09:00'}` } } : {}),
              createdAt:new Date().toISOString() });
            added++;
          }
          if (added) A.log(data,`Importou ${added} demandas no cronograma de ${client.name}`,'client-open',clientId);
        },{quiet:true});
        if (!added) throw new Error('As demandas já existem no cronograma.');
        A.toast(`${added} demandas importadas.`);
      }
    });
  }
  A.register('services',render);
  A.handle('demand-new',() => editor());
  A.handle('demand-open',open);
  A.handle('demand-edit',id => editor(id));
  A.handle('demand-new-for-client',id => editor(null,{clientId:id}));
  A.handle('demand-edit-on-date',(_,date) => editor(null,{date}));
  A.handle('social-new',id => editor(null,{social:true, clientId:id}));
  A.handle('demand-check-add',id => editText(id,false));
  A.handle('demand-comment',id => editText(id,true));
  A.handle('demand-template',id => {
    const item = row(id);
    U.form({ title:'Salvar modelo de demanda',fields:U.input('Nome do modelo','name',{value:item.title,span:true}),
      save:async fields => {
        if (!fields.name.trim()) throw new Error('Informe o nome do modelo.');
        await A.save(data => data.templates.push({ id:D.uid(),kind:'demand',name:fields.name.trim(),category:item.category,notes:item.notes,
          checklist:D.list(item.checklist).map(check=>check.title) }));
      },after:() => open(id) });
  });
  A.handle('demand-delete',(id,_,button)=>A.remove('services',id,button));
  A.handle('demand-mode',(_,mode)=>{ selected.clear(); A.setPref('demand-mode',mode); A.refresh(); });
  A.handle('demand-filter',(_,value)=>{
    const [filter,arg] = value.split(':');
    selected.clear();
    A.setPref('demand-filters',filter === 'client' ? { clientId:arg } : filter === 'status' ? { status:arg } : { scope:filter });
    A.go('services');
  });
  A.handle('demand-reset',()=>{ selected.clear(); A.setPref('demand-filters',{}); A.refresh(); });
  A.handle('demand-selection-clear',()=>{ selected.clear(); paintSelection(); });
  A.handle('demand-fold-all',(_,mode)=>A.collapseSections([...document.querySelectorAll('[data-demand-results] [data-record-fold]')],mode === 'close'));
  A.handle('demand-bulk',async ()=>{
    const status = document.querySelector('#bulkDemandStatus')?.value;
    if (!status) throw new Error('Escolha o status para as demandas selecionadas.');
    const ids = [...selected];
    await changeStatuses(ids,status);
    for (const id of ids) selected.delete(id);
    paintSelection();
  });
  A.handle('schedule-choose',id=>chooseSchedule(id));
  A.handle('schedule-tools',(id,month)=>scheduleTools(id,month));
  A.handle('schedule-pdf',(id,month)=>openClientSchedulePdfModal(id,month || null));

  document.addEventListener('change',async event => {
    const target = event.target;
    const { status, demandCheck, selectDemand, selectGroup, demandFilter } = target.dataset;
    try {
      if (status) {
        if (A.busy) { if (row(status)) target.value = D.status(row(status)); return; }
        await changeStatuses([status],target.value);
      }
      if (demandCheck) {
        await A.save(data => {
          const item = select(data,demandCheck);
          const check = D.find(item.checklist,target.dataset.value);
          if (!check) throw new Error('Item não encontrado.');
          check.done = target.checked;
          history(item,`${check.done ? 'Concluiu' : 'Reabriu'} “${check.title}”`);
        }, {quiet:true});
        open(demandCheck);
      }
      if (selectDemand || selectGroup) {
        for (const id of (selectGroup || selectDemand).split(',')) if (target.checked) selected.add(id); else selected.delete(id);
        paintSelection();
      }
      if (demandFilter && target.tagName !== 'INPUT' || demandFilter && target.type === 'date') updateFilter(demandFilter,target.value);
    } catch (error) {
      if (status && row(status)) target.value = D.status(row(status));
      if (demandCheck) target.checked = !target.checked;
      A.toast(error.message,true);
    }
  });
  document.querySelector('#view').addEventListener('input',event => { if (event.target.dataset.demandFilter === 'query') updateFilter('query',event.target.value); });
  document.querySelector('#view').addEventListener('toggle',event => { if (event.target.matches('.extended-filters') && event.target.isConnected) A.setPref('demand-more',event.target.open); },true);
  document.addEventListener('dragstart',event=>{
    const item = event.target.closest('[data-drag-demand]');
    if (item && !A.busy) {
      item.dataset.dragging = '';
      event.dataTransfer.setData(type,item.dataset.dragDemand);
      event.dataTransfer.effectAllowed='move';
    }
  });
  function endDrag() {
    for (const card of document.querySelectorAll('[data-dragging]')) delete card.dataset.dragging;
    for (const lane of document.querySelectorAll('[data-over]')) delete lane.dataset.over;
  }
  document.addEventListener('dragend',endDrag);
  document.addEventListener('dragover',event=>{
    if (![...event.dataTransfer.types].includes(type)) return;
    const board = event.target.closest('.kanban');
    if (board) {
      const { left, right } = board.getBoundingClientRect();
      if (event.clientX < left + 28) board.scrollLeft -= 36;
      if (event.clientX > right - 28) board.scrollLeft += 36;
    }
    const target = event.target.closest('[data-drop-status],[data-drop-date]');
    if (target) { event.preventDefault(); event.dataTransfer.dropEffect='move'; target.dataset.over='true'; }
  });
  document.addEventListener('dragleave',event=>{
    const target = event.target.closest('[data-drop-status],[data-drop-date]');
    if (target && !target.contains(event.relatedTarget)) delete target.dataset.over;
  });
  document.addEventListener('drop',async event=>{
    const target = event.target.closest('[data-drop-status],[data-drop-date]');
    const id = event.dataTransfer.getData(type);
    if (!target || !id) return;
    event.preventDefault();
    endDrag();
    try {
      if (target.dataset.dropStatus) await changeStatuses([id],target.dataset.dropStatus);
      else await reschedule(id,target.dataset.dropDate);
    } catch (error) { A.toast(error.message,true); }
  });
  async function reschedule(id,date) {
    await A.save(data => {
      const item = select(data,id);
      item.date = date;
      history(item,`Remarcou para ${prettyDate(date)}`);
      A.log(data,`Remarcou ${item.title}`,'demand-open',id);
    },{optimistic:true,message:'Prazo reagendado.'});
  }
    return { editor, open, reschedule, history, changeStatuses, clientName, visible: filtered };
})();
