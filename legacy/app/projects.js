'use strict';

const BowProjects = (() => {
  const A = BowApp, D = BowDomain, U = UI;
  const categories = ['Identidade visual', 'Branding', 'Landing page', 'Website institucional', 'Aplicativo', 'Produção audiovisual', 'Outro'];
  const tabs = [['overview','Visão geral'], ['tasks','Etapas e tarefas'], ['deliverables','Entregáveis'], ['files','Arquivos e links'], ['finance','Financeiro'], ['approvals','Aprovações'], ['history','Histórico']];
  const statusChoices = [['','Automático'], ...D.PROJECT_STATUSES];
  const project = id => D.find(db.projects, id);
  const deliveries = row => D.active(row.deliverables);
  const linked = (row, delivery) => D.active(db.services).filter(item => String(item.projectId) === String(row.id) && (!delivery || String(item.deliverableId) === String(delivery.id)));
  const nextMilestone = row => [...D.active(row.milestones).filter(item => !item.done), ...deliveries(row).filter(item => !['Concluído','Cancelado'].includes(item.status))]
    .filter(item => item.date && item.date >= D.nowDay()).sort((a,b) => a.date.localeCompare(b.date))[0];
  function ownersInput(value) { return U.input('Responsáveis', 'ownerIds', { type:'multiple', choices:A.owners(), value, span:true, optional:true }); }
  function selectProject(data, id) {
    const row = D.find(data.projects,id);
    if (!row || row.archivedAt) throw new Error('Este projeto não está mais disponível.');
    return row;
  }
  function editor(id, clientId = '') {
    const item = project(id) || {};
    const selectedId = item.clientId ?? clientId;
    const templates = D.active(db.templates).filter(row => row.kind === 'project');
    const choices = [...new Set([...categories, item.category].filter(Boolean))];
    let resultId;
    U.form({
      title: id ? 'Editar projeto' : 'Novo projeto',
      fields: U.input('Nome do projeto','name',{ value:item.name,span:true })
        + U.input('Cliente','clientId',{ choices:A.clientChoices(), value:selectedId,optional:true })
        + U.input('Categoria','category',{ choices, value:item.category || choices[0] })
        + U.input('Status','status',{ choices:statusChoices, value:item.status || '',optional:true })
        + U.input('Prioridade','priority',{ choices:D.PRIORITIES, value:item.priority || 'Normal' })
        + U.input('Início','startDate',{ type:'date', value:item.startDate || D.nowDay(),optional:true })
        + U.input('Entrega','endDate',{ type:'date', value:item.endDate,optional:true })
        + ownersInput(item.ownerIds)
        + U.input('Escopo e observações','description',{ type:'textarea', value:[item.description,item.notes].filter(Boolean).join('\n\n'), span:true, optional:true })
        + (!id && templates.length ? U.input('Modelo de projeto','template',{ choices:[['','Começar do zero'], ...templates.map(row => [row.id,row.name])], optional:true }) : ''),
      save: async (fields, form) => {
        fields.name = fields.name.trim();
        if (!fields.name) throw new Error('Informe o nome do projeto.');
        if (fields.endDate && fields.startDate && fields.endDate < fields.startDate) throw new Error('A entrega precisa ser igual ou posterior à data de início.');
        if (id && String(item.clientId || '') !== String(fields.clientId) && linked(item).length) throw new Error('Mova as demandas vinculadas antes de trocar o cliente.');
        const { template, ...fieldsToSave } = fields;
        resultId = id || D.uid();
        const preset = D.find(db.templates, template);
        await A.save(data => {
          const row = id ? selectProject(data,id) : { id:resultId, createdAt:new Date().toISOString(), deliverables:[], files:[], milestones:[], approvals:[] };
          Object.assign(row,fieldsToSave,{ ownerIds:form.getAll('ownerIds') });
          if (item.notes) row.notes = '';
          if (!id) {
            if (preset) row.deliverables = D.list(preset.deliverables).map(delivery => ({
              id:D.uid(), title:delivery.title, description:delivery.description, tasks:D.list(delivery.tasks).map(task => ({
                id:D.uid(), title:task.title, status:'Pendente', subtasks:D.list(task.subtasks).map(sub => ({ id:D.uid(),title:sub.title,status:'Pendente' }))
              }))
            }));
            data.projects.push(row);
          }
          A.log(data, `${id ? 'Atualizou' : 'Criou'} o projeto ${row.name}`, 'project-open',row.id);
        });
      },
      after: () => A.go('projects',resultId)
    });
  }

  function meta(row) {
    const client = D.clientOf(db,row);
    return { client, name:client?.name || 'Projeto interno', symbol:U.avatar(client?.name || row.name,client?.logoData), progress:D.projectProgress(row, db.services), status:D.projectStatus(row, db.services) };
  }
  function card(row, board = false) {
    const info = meta(row), milestone = nextMilestone(row);
    return `<article class="${board ? 'kanban-card' : 'panel record-card'} stack">
      <div class="identity">${info.symbol}<div>${U.link('project-open',row.name,row.id,info.name)}</div></div>
      <div class="between">${U.badge(info.status)}<small>${esc(row.priority || 'Normal')}</small></div>
      ${U.progress(info.progress.percent,`Progresso de ${row.name}`)}
      <dl class="record-meta"><div><dt>Categoria</dt><dd>${esc(row.category || '—')}</dd></div><div><dt>Entrega</dt><dd>${prettyDate(row.endDate)}</dd></div><div><dt>Próximo marco</dt><dd>${esc(milestone?.title || '—')}</dd></div></dl>${A.ownerStack(row.ownerIds)}</article>`;
  }
  function listPage() {
    const current = A.pref('project-mode','cards');
    const clientFilter = A.availableClientId(A.pref('project-client',''));
    const rows = D.active(db.projects).filter(row => !clientFilter || String(row.clientId) === String(clientFilter)).sort((a,b) => (a.endDate || '9999').localeCompare(b.endDate || '9999'));
    const statuses = new Map(rows.map(row => [row.id,D.projectStatus(row,db.services)]));
    const closed = row => D.isClosedProject(statuses.get(row.id));
    const cols = ['Projeto','Categoria','Responsáveis','Status','Prioridade','Entrega','Progresso','Próximo marco'];
    const preference = 'project-collapsed';
    function group(title, records, ended) {
      const opts = { id:ended ? 'project-ended' : 'project-active',count:records.length,preference };
      if (!records.length) return U.recordSection(title,`<div class="panel">${U.empty(ended ? 'Nenhum projeto encerrado.' : 'Nenhum projeto ativo.', '', 'folder')}</div>`,opts);
      const contents = current === 'list'
      ? `<div class="panel table-panel">${U.table(cols,records.map(row => {
        const info = meta(row);
        return [`<div class="identity">${info.symbol}<div>${U.link('project-open',row.name,row.id,info.name)}</div></div>`,esc(row.category || '—'),A.ownerStack(row.ownerIds),U.badge(info.status),esc(row.priority || 'Normal'),prettyDate(row.endDate),U.progress(info.progress.percent),esc(nextMilestone(row)?.title || '—')];
      }))}</div>` : current === 'board'
      ? `<div class="kanban" role="region" aria-label="Kanban de ${title.toLowerCase()}" tabindex="0">${[...new Set([...D.PROJECT_STATUSES.filter(status=>D.isClosedProject(status) === ended),...records.map(row=>statuses.get(row.id))])].map(status => {
        const items = records.filter(row => statuses.get(row.id) === status);
        return U.recordSection(status,items.map(row => card(row,true)).join(''),{
          id:`project-lane-${D.norm(status).replaceAll(' ','-')}`,count:items.length,preference,lane:true
        });
      }).join('')}</div>` : `<div class="card-grid">${records.map(row => card(row)).join('')}</div>`;
      return U.recordSection(title,contents,opts);
    }
    return U.page('Projetos', `<div class="stack">${U.tabs('project-mode',[['cards','Cards','grid'],['list','Lista','list'],['board','Kanban','board']],current,'Exibição dos projetos')}<div class="filter-bar"><label class="field"><span>Cliente</span><select id="projectClientFilter">${U.options([['','Todos os clientes'], ...A.clientChoices().slice(1)],clientFilter)}</select></label></div>
    <div class="stack record-groups">${group('Projetos ativos',rows.filter(row=>!closed(row)),false)}${group('Projetos encerrados',rows.filter(closed),true)}</div></div>`,U.action('project-new','Novo projeto','plus',{className:'primary'}));
  }

  const localKey = (delivery, task, sub) => [delivery.id,task?.id,sub?.id].filter(Boolean).join('/');
  function taskRows(row, delivery) {
    const tasks = D.active(delivery.tasks);
    const taskToggle = (task, sub) => `<label class="check-field"><input type="checkbox" data-project-check="${esc(row.id)}" data-value="${esc(localKey(delivery,task,sub))}" ${(sub || task).status === 'Concluído' ? 'checked' : ''}><span>${esc((sub || task).title)}</span></label>`;
    const taskList = tasks.map(task => `<li class="task-block">
      <div class="between">${D.active(task.subtasks).length ? `<strong>${esc(task.title)}</strong>` : taskToggle(task)}
      <div class="toolbar"><small>${prettyDate(task.date)}</small>${A.ownerStack(task.ownerIds)}${U.action('project-part-edit','Editar tarefa','edit',{id:row.id,value:`task/${localKey(delivery,task)}`,iconOnly:true,className:'ghost'})}</div></div>
      ${D.active(task.subtasks).length ? `<ul class="subtasks row-list">${D.active(task.subtasks).map(sub => `<li>${taskToggle(task,sub)}${U.action('project-part-edit','Editar subtarefa','edit',{id:row.id,value:`subtask/${localKey(delivery,task,sub)}`,iconOnly:true,className:'ghost'})}</li>`).join('')}</ul>` : ''}
      ${U.action('project-part-edit','Subtarefa','plus',{id:row.id,value:`subtask/${localKey(delivery,task)}`,className:'ghost'})}</li>`);
    const demandList = linked(row,delivery).map(item => `<li>${U.link('demand-open',item.title,item.id,'Demanda vinculada')}${U.statusSelect(item)}</li>`);
    return tasks.length || demandList.length ? `<ul class="row-list">${[...taskList,...demandList].join('')}</ul>` : U.empty('Nenhuma tarefa neste entregável.', '', 'tasks');
  }
  function deliverables(row, tasks = false) {
    return deliveries(row).length ? deliveries(row).map(delivery => {
      const progress = D.projectProgress({ ...row, deliverables:[delivery] },linked(row,delivery));
      const header = `<div class="toolbar">${U.action('project-part-edit','Editar entregável','edit',{id:row.id,value:`deliverable/${delivery.id}`,iconOnly:true,className:'ghost'})}${tasks ? U.action('project-part-edit','Nova tarefa','plus',{ id:row.id,value:`task/${delivery.id}` }) : ''}</div>`;
      return U.panel(delivery.title, `<div class="stack">${delivery.description ? `<p class="multiline muted">${esc(delivery.description)}</p>` : ''}
        <div class="between"><small>${progress.done} de ${progress.total} tarefas concluídas</small><small>${prettyDate(delivery.date)}</small></div>
        ${U.progress(progress.percent,`Progresso de ${delivery.title}`)}${tasks ? taskRows(row,delivery) : U.badge(delivery.status || 'Pendente')}</div>`,header);
    }).join('') : U.panel('Escopo do projeto',U.empty('Crie o primeiro entregável.', 'Agrupe tarefas e subtarefas por entrega.', 'box'));
  }

  function fileRows(row, canEdit = true) {
    return D.active(row.files).length ? `<ul class="row-list">${D.active(row.files).map(file => {
      const url = safeUrl(file.url);
      return `<li><div class="identity"><span class="metric-icon">${U.icon(file.url ? 'link' : 'folder',16)}</span><div><strong>${esc(file.name)}</strong><small>${esc(url ? new URL(url).hostname : file.fileName || 'Arquivo anexado')}</small></div></div><div class="toolbar">
        ${url ? `<a class="button" target="_blank" rel="noopener noreferrer" href="${esc(url)}">Abrir</a>` : U.action('project-file-download','Baixar','download',{ id:row.id,value:file.id })}
        ${canEdit ? U.action('project-part-edit','Editar arquivo','edit',{id:row.id,value:`file/${file.id}`,iconOnly:true,className:'ghost'}) : ''}</div></li>`;
    }).join('')}</ul>` : U.empty('Nenhum arquivo ou link.', '', 'folder');
  }
  function finance(row) {
    const items = [...D.active(db.incomes).filter(item => String(item.projectId) === String(row.id)).map(item => [item,'income-edit']),
      ...D.active(db.expenses).filter(item => String(item.projectId) === String(row.id)).map(item => [item,'expense-edit'])];
    return U.panel('Lançamentos do projeto',U.table(['Lançamento','Vencimento','Status','Valor'],items.map(([item,action]) => [
      U.link(action,item.description,item.id),prettyDate(item.due),U.badge(item.status),money(item.value)
    ]),U.empty('Nenhum lançamento vinculado.')),`<div class="toolbar">${U.action('income-project','Conta a receber','plus',{ id:row.id })}${U.action('expense-project','Despesa','plus',{ id:row.id })}</div>`);
  }
  function approvals(row) {
    const items = D.active(row.approvals);
    return U.panel('Revisão e aprovação', items.length ? `<ul class="row-list">${items.map(item => `<li><div class="row-copy"><strong>${esc(item.title)}</strong><small>${esc(D.find(row.deliverables,item.deliverableId)?.title || '')}</small><small class="multiline">${esc(item.notes || '')}</small></div><div class="toolbar">${U.badge(item.status)}${U.action('project-part-edit','Registrar decisão','edit',{id:row.id,value:`approval/${item.id}`})}</div></li>`).join('')}</ul>` : U.empty('Nenhuma aprovação solicitada.', '', 'hourglass'),
    U.action('project-part-edit','Solicitar aprovação','plus',{id:row.id,value:'approval'}));
  }
  function timeline(row) {
    const milestones = D.active(row.milestones).map(item => ({ ...item, kind:'milestone' }));
    const items = [...deliveries(row).map(item => ({ ...item, kind:'deliverable' })), ...milestones]
      .sort((a,b) => (a.date || '9999').localeCompare(b.date || '9999'));
    return U.panel('Etapas e marcos', items.length ? `<ol class="row-list timeline">${items.map(item => `<li><div class="row-copy"><strong>${esc(item.title)}</strong><small>${item.kind === 'milestone' ? 'Marco' : 'Entregável'} · ${prettyDate(item.date)}</small></div>
      ${item.done ? U.badge('Concluído') : ''}${U.action('project-part-edit','Editar','edit',{id:row.id,value:`${item.kind}/${item.id}`,iconOnly:true,className:'ghost'})}</li>`).join('')}</ol>` : U.empty('Nenhum marco cadastrado.', '', 'calendar'),
      U.action('project-part-edit','Novo marco','plus',{id:row.id,value:'milestone'}));
  }
  function detail(route) {
    const row = project(route.id);
    if (!row || row.archivedAt) return U.page('Projeto indisponível',U.empty('Este projeto não está disponível.','', 'folder',U.action('navigate','Voltar para projetos','left',{ value:'projects' })));
    const info = meta(row), milestone = nextMilestone(row);
    const allowed = tabs.filter(([key]) => key !== 'finance' || BowStore.hasFinance());
    const active = allowed.some(([key]) => key === route.tab) ? route.tab : 'overview';
    const assigned = A.ownerStack(row.ownerIds);
    const addDelivery = U.action('project-part-edit','Novo entregável','plus',{id:row.id,value:'deliverable',className:'primary'});
    const contents = {
      overview: () => `<div class="overview-grid">${U.panel('Escopo e responsabilidades',`<div class="stack"><p class="multiline">${esc([row.description,row.notes].filter(Boolean).join('\n\n') || 'Sem escopo descrito.')}</p><div class="between"><span class="muted">Responsáveis</span>${assigned}</div>${D.active(row.legacyTeam).length ? `<div><h3>Participantes vinculados</h3><ul class="row-list">${D.active(row.legacyTeam).map(member => `<li><div class="row-copy"><strong>${esc(member.name)}</strong><small>${esc(member.role || '')}${member.email ? ` · ${esc(member.email)}` : ''}</small></div></li>`).join('')}</ul></div>` : ''}</div>`)}${timeline(row)}</div>`,
      tasks: () => `<div class="section-head"><h2>Etapas do projeto</h2>${addDelivery}</div>${deliverables(row,true)}`,
      deliverables: () => `<div class="section-head"><h2>Entregáveis do projeto</h2>${addDelivery}</div>${deliverables(row)}`,
      files: () => U.panel('Arquivos e links',fileRows(row),U.action('project-part-edit','Adicionar arquivo ou link','plus',{id:row.id,value:'file'})),
      finance: () => finance(row), approvals: () => approvals(row),
      history: () => U.panel('Atividade do projeto',BowDashboard.activityList(D.active(db.activity).filter(item => item.target === 'project-open' && String(item.targetId) === String(row.id)).sort((a,b) => b.time.localeCompare(a.time))))
    };
    return U.page(row.name, `<div class="stack"><section class="panel project-summary stack"><div class="between"><div class="identity">${info.symbol}<div><strong>${esc(info.name)}</strong><small>${esc(row.category || 'Projeto')}</small></div></div><div class="toolbar">${U.badge(info.status)}${U.badge(row.priority || 'Normal')}</div></div>
      <div class="between"><small>${info.progress.done} de ${info.progress.total} tarefas concluídas</small><small>Entrega em ${prettyDate(row.endDate)}${milestone ? ` · ${esc(milestone.title)}` : ''}</small></div>${U.progress(info.progress.percent,`Progresso de ${row.name}`)}</section>
      ${U.tabs('project-tab',allowed,active,'Seções do projeto')}${contents[active]()}
      ${active === 'overview' ? `<div class="toolbar">${U.action('project-template','Salvar como modelo','layers',{id:row.id})}</div>` : ''}</div>`,
      `${U.action('navigate','Projetos','left',{value:'projects',className:'ghost'})}${U.action('project-fav',A.pref('favorites',[]).includes(String(row.id)) ? 'Remover favorito' : 'Favoritar','star',{id:row.id,iconOnly:true})}${U.action('project-edit','Editar projeto','edit',{id:row.id})}${U.action('agents-summary','Resumir projeto','sparkles',{id:row.id,value:'project',className:'ghost'})}
      ${A.canRemove('projects') ? U.action('project-delete','Excluir projeto','trash',{id:row.id,className:'danger'}) : ''}`);
  }

  function projectPart(row, encoded) {
    const [kind, first, second, third] = encoded.split('/');
    const names = { deliverable:'entregável', task:'tarefa', subtask:'subtarefa', file:'arquivo ou link', milestone:'marco', approval:'aprovação' };
    if (!Object.hasOwn(names,kind)) throw new Error('Item de projeto indisponível.');
    let owner = row, field = { deliverable:'deliverables', milestone:'milestones', file:'files', approval:'approvals' }[kind], partId = first;
    if (kind === 'task' || kind === 'subtask') {
      const delivery = D.find(row.deliverables,first);
      owner = kind === 'task' ? delivery : D.find(delivery?.tasks,second);
      field = kind === 'task' ? 'tasks' : 'subtasks';
      partId = kind === 'task' ? second : third;
    }
    const item = D.find(owner?.[field],partId);
    if (!owner || owner.archivedAt || (partId && !item) || item?.archivedAt) throw new Error('Item de projeto indisponível.');
    return { kind, name:names[kind], owner, field, item };
  }

  function editPart(id, encoded) {
    const row = selectProject(db,id);
    const part = projectPart(row,encoded);
    const { kind, name:kindName } = part;
    const item = part.item || {};
    const isFile = kind === 'file', isApproval = kind === 'approval', isMilestone = kind === 'milestone';
    const fieldTitle = isFile ? 'Nome' : 'Título';
    const fields = U.input(fieldTitle,isFile ? 'name' : 'title',{ value:isFile ? item.name : item.title,span:true })
      + (isFile ? U.input('Link','url',{ type:'url',value:item.url, optional:true,span:true }) + U.input('Anexo','attachment',{ type:'file',optional:true,span:true,hint:item.fileName || 'Até 5 MB. Para arquivos maiores, use um link.' }) : '')
      + (isApproval ? U.input('Entregável','deliverableId',{ choices:[['','Projeto inteiro'],...deliveries(row).map(delivery => [delivery.id,delivery.title])],value:item.deliverableId,optional:true })
        + U.input('Decisão','status',{ choices:['Em revisão','Aprovado','Alterações solicitadas'],value:item.status || 'Em revisão' }) + U.input('Observações','notes',{ type:'textarea',value:item.notes,optional:true,span:true }) : '')
      + (!isFile && !isApproval ? U.input('Prazo','date',{ type:'date', value:item.date, optional:true }) + U.input('Status','status',{ choices:['Pendente','Em andamento','Concluído','Cancelado'], value:item.status || (item.done ? 'Concluído' : 'Pendente') }) : '')
      + (kind === 'task' || kind === 'subtask' ? ownersInput(item.ownerIds) : '')
      + (kind === 'deliverable' ? U.input('Descrição','description',{ type:'textarea', value:item.description, optional:true,span:true }) : '');
    U.form({
      title: `${part.item ? 'Editar' : 'Adicionar'} ${kindName}`, fields,
      actions: part.item ? U.action('project-part-delete',`Excluir ${kindName}`,'trash',{id,value:encoded,className:'danger'}) : '',
      save: async (form, data) => {
        const title = (form.name || form.title || '').trim();
        if (!title) throw new Error('Informe um título.');
        const { attachment, ...props } = form;
        if (isFile) {
          const url = safeUrl(form.url);
          if (form.url && !url) throw new Error('Informe um link http ou https.');
          if (!url && !attachment?.size && !item.data) throw new Error('Anexe um arquivo ou informe um link.');
          const size = (attachment?.size || (!url ? item.size : 0) || 0) + D.active(row.files).filter(record => record.id !== item.id).reduce((n,record) => n + (Number(record.size) || 0),0);
          if (size > 15 * 1024 * 1024) throw new Error('Limite de 15 MB em anexos por projeto atingido.');
          if (attachment?.size) Object.assign(props,{ data:await U.fileData(attachment), fileName:attachment.name, size:attachment.size, url:'' });
          else if (url) Object.assign(props,{ url, data:'', fileName:'', size:0 });
        }
        await A.save(next => {
          const open = selectProject(next,id);
          const { owner, field, item:existing } = projectPart(open,encoded);
          const entry = existing || { id:D.uid() };
          Object.assign(entry,props,{ [isFile ? 'name' : 'title']:title });
          if (kind === 'task' || kind === 'subtask') entry.ownerIds = data.getAll('ownerIds');
          if (isMilestone) entry.done = form.status === 'Concluído';
          if (isApproval) entry.updatedAt = new Date().toISOString();
          if (!existing) owner[field] = [...D.list(owner[field]),entry];
          A.log(next,`${isApproval ? form.status : existing ? 'Atualizou' : 'Adicionou'} · ${title}`,'project-open',id);
        });
      }
    });
  }
  function deletePart(id, encoded, button) {
    const { item, kind } = projectPart(selectProject(db,id),encoded);
    if (!item) throw new Error('Item de projeto indisponível.');
    const label = item.title || item.name;
    const impact = kind === 'deliverable'
      ? 'As tarefas e subtarefas desse entregável também serão excluídas. Os vínculos com esse entregável serão removidos das demandas e aprovações.'
      : kind === 'task' && D.list(item.subtasks).length ? 'As subtarefas também serão excluídas.' : '';
    return A.confirmDeletion(label, data => {
      const row = selectProject(data,id);
      const current = projectPart(row,encoded);
      if (kind === 'deliverable') D.unlinkDeliverable(data,row,current.item.id);
      current.owner[current.field] = D.without(current.owner[current.field],current.item.id);
      A.log(data,`Excluiu · ${label}`,'project-open',id);
    },{button,impact});
  }
  async function saveTemplate(id) {
    const row = project(id);
    if (!row) return;
    U.form({
      title:'Salvar modelo de projeto', fields:U.input('Nome do modelo','name',{ value:row.name,span:true }),
      save: async fields => {
        if (!fields.name.trim()) throw new Error('Informe o nome do modelo.');
        await A.save(data => data.templates.push({ id:D.uid(),kind:'project',name:fields.name.trim(),deliverables:deliveries(row).map(delivery => ({
          title:delivery.title,description:delivery.description,tasks:D.active(delivery.tasks).map(task => ({ title:task.title,subtasks:D.active(task.subtasks).map(sub => ({title:sub.title})) }))
        })) }),{message:'Modelo de projeto salvo.'});
      }
    });
  }
  A.register('projects',route => route.id ? detail(route) : listPage());
  A.handle('project-new',() => editor());
  A.handle('project-open',id => { document.querySelector('#recordDialog').close(); A.go('projects',id); });
  A.handle('project-new-for-client',id => editor(null,id));
  A.handle('project-edit',id => editor(id));
  A.handle('project-tab',(_,tab) => A.go('projects',A.route.id,tab));
  A.handle('project-mode',(_,mode) => { A.setPref('project-mode',mode); A.refresh(); });
  A.handle('project-part-edit',editPart);
  A.handle('project-part-delete',deletePart);
  A.handle('project-template',saveTemplate);
  A.handle('project-fav',id => {
    const ids = A.pref('favorites',[]);
    const current = ids.includes(String(id));
    A.setPref('favorites',current ? ids.filter(value => value !== String(id)) : [...ids,String(id)]);
    A.refresh(); A.toast(current ? 'Favorito removido.' : 'Projeto favoritado.');
  });
  A.handle('project-delete',async (id,_,button) => { if (await A.remove('projects',id,button)) A.go('projects'); });
  A.handle('project-file-download',(id,fileId) => {
    const file = D.find(project(id)?.files,fileId);
    if (!file?.data || !/^data:[a-z0-9.+/-]*;base64,[a-z0-9+/=]+$/i.test(file.data)) throw new Error('Arquivo indisponível.');
    const raw = atob(file.data.split(',')[1]);
    U.download(file.fileName || file.name, new Blob([Uint8Array.from(raw, char => char.charCodeAt(0))],{ type:'application/octet-stream' }));
  });
  document.querySelector('#view').addEventListener('change',async event => {
    const target = event.target;
    if (target.id === 'projectClientFilter') { A.setPref('project-client',target.value); A.refresh(); }
    if (target.dataset.projectCheck) {
      const [deliveryId,taskId,subId] = target.dataset.value.split('/');
      const id = target.dataset.projectCheck;
      try {
        await A.save(data => {
          const task = D.find(D.find(selectProject(data,id).deliverables,deliveryId)?.tasks,taskId);
          const selected = subId ? D.find(task?.subtasks,subId) : task;
          if (!selected) throw new Error('Tarefa indisponível.');
          selected.status = target.checked ? 'Concluído' : 'Pendente';
          A.log(data,`${target.checked ? 'Concluiu' : 'Reabriu'} ${selected.title}`,'project-open',id);
        },{optimistic:true});
      } catch (error) { target.checked = !target.checked; A.toast(error.message,true); }
    }
  });
  return { fileRows, nextMilestone };
})();
