'use strict';

(() => {
  const A = BowApp, D = BowDomain, U = UI;
  const tabs = [['overview','Visão geral'], ['data','Cadastro'], ['briefings','Briefings'], ['projects','Projetos'], ['demands','Demandas'], ['finance','Financeiro'], ['contracts','Contratos'], ['files','Arquivos'], ['history','Histórico']];
  const contracts = [['Serviço','Recorrente'], ['Projeto','Projeto pontual']];
  function pending(client) {
    return D.forClient(db, db.incomes, client.id).filter(item => item.status !== 'Recebido').sort((a,b) => (a.due || '').localeCompare(b.due || ''));
  }
  const serviceTags = client => String(client.service || '').split(',').map(text => text.trim()).filter(Boolean);
  const projects = client => D.forClient(db, db.projects, client.id);
  const demands = client => D.forClient(db, db.services, client.id).filter(D.isOpen);
  const displayType = value => contracts.find(item => item[0] === value)?.[1] || value || 'Sem tipo';
  const part = (label, value) => `<div><dt>${esc(label)}</dt><dd>${value}</dd></div>`;
  const projectCount = client => projects(client).filter(row => !D.isClosedProject(D.projectStatus(row, db.services))).length;
  function editor(id) {
    const item = D.find(db.clients, id) || {};
    const financial = BowStore.hasFinance();
    const selections = D.list(item.ownerIds);
    U.form({
      title: id ? 'Editar cliente' : 'Novo cliente',
      fields: U.input('Nome', 'name', { value: item.name, span: true })
        + U.input('Tipo de contrato', 'clientCategory', { choices: contracts, value: item.clientCategory || 'Serviço' })
        + U.input('Status da parceria', 'status', { choices: ['Ativo','Pausado','Encerrado'], value: item.status || 'Ativo' })
        + U.input('Serviços contratados', 'service', { value: item.service, span: true, optional: true, hint: 'Separe os serviços por vírgulas.' })
        + U.input('Início da parceria', 'startDate', { type: 'date', value: item.startDate || D.nowDay(), optional: true })
        + U.input('Logo do cliente', 'logo', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', optional: true })
        + U.input('Responsáveis', 'ownerIds', { type: 'multiple', choices: A.owners(), value: selections, optional: true, span: true })
        + (financial ? U.input('Valor contratado (R$)', 'value', { type:'number', min:0, step:.01, value:item.value, optional:true })
          + U.input('Meio de pagamento', 'payment', { value: item.payment || 'Pix', choices: ['Pix','Transferência Bancária','Boleto Bancário','Cartão de Crédito','Outro'] })
          + U.input('Contato', 'contact', { value: item.contact, optional: true })
          + U.input('WhatsApp', 'phone', { type:'tel', value: item.phone, optional: true })
          + U.input('E-mail', 'email', { type:'email', value: item.email, optional: true })
          + U.input('CNPJ', 'cnpj', { value: item.cnpj, optional: true })
          + U.input('Contrato PDF', 'contract', { type:'file', accept:'application/pdf', optional:true, span:true, hint:item.contractPdfName || 'Até 7 MB.' })
          + U.input('Link do contrato', 'contractPdfUrl', { type:'url', value:item.contractPdfUrl, optional:true, span:true }) : ''),
      save: async (fields, data) => {
        const name = fields.name.trim();
        if (!name || D.list(db.clients).some(row => String(row.id) !== String(id) && D.norm(row.name) === D.norm(name))) throw new Error('Informe um nome único para o cliente.');
        const logo = fields.logo?.size ? (await processMediaFile(fields.logo, 576)).data : '';
        if (logo && !safeImage(logo)) throw new Error('Selecione uma imagem PNG, JPEG, WebP ou GIF.');
        if (fields.contract?.size && fields.contract.type !== 'application/pdf') throw new Error('Selecione um arquivo PDF.');
        const contract = await U.fileData(fields.contract, 7 * 1024 * 1024);
        const contractLink = safeUrl(fields.contractPdfUrl);
        if (fields.contractPdfUrl && !contractLink) throw new Error('Informe um link http ou https.');
        const rowId = item.id || D.rowId();
        await A.save(next => {
          const current = D.editable(next.clients, id);
          const row = current || { id: rowId, createdAt: new Date().toISOString() };
          Object.assign(row, {
            name, clientCategory: fields.clientCategory, status: fields.status, service: fields.service,
            startDate: fields.startDate, ownerIds: data.getAll('ownerIds'), ...(logo ? { logoData: logo } : {})
          });
          if (financial) Object.assign(row, {
            ...(fields.value !== '' ? { value: Number(fields.value) } : { value: '' }),
            payment: fields.payment, contact: fields.contact, phone: fields.phone, email: fields.email, cnpj: fields.cnpj, contractPdfUrl: contractLink,
            ...(contract ? { contractPdfData: contract, contractPdfName: fields.contract.name } : {})
          });
          if (!current) next.clients.push(row);
          next.serviceTags = [...new Set([...next.serviceTags, ...serviceTags(row)])];
          // Keep compatibility names while preserving stable IDs for old and new records.
          if (current && item.name !== name) {
            D.forClient({ ...next, clients:[...next.clients.filter(client => client.id !== rowId), { ...row, name: item.name }] }, next.services, rowId)
              .forEach(service => { service.client = name; service.clientId = rowId; });
          }
          A.log(next, `${current ? 'Atualizou' : 'Cadastrou'} ${name}`, 'client-open', rowId);
        });
      }
    });
  }
  function listPage() {
    const mode = A.pref('client-mode', 'cards');
    const query = A.pref('client-query', '');
    const sort = A.pref('client-sort', 'name');
    const items = D.active(db.clients).filter(client => D.norm(`${client.name} ${client.service || ''}`).includes(D.norm(query)))
      .sort((a,b) => sort === 'recent' ? String(b.createdAt || b.startDate || '').localeCompare(a.createdAt || a.startDate || '') : a.name.localeCompare(b.name, 'pt-BR'));
    const financial = BowStore.hasFinance();
    const list = rows => U.table(['Cliente', 'Serviços', 'Contrato', 'Parceria', 'Projetos', 'Demandas', 'Responsáveis', ...(financial ? ['Valor', 'Próximo pagamento'] : [])], rows.map(client => [
      `<div class="identity">${U.avatar(client.name, client.logoData)}${U.link('client-open', client.name, client.id)}</div>`,
      esc(client.service || '—'), esc(displayType(client.clientCategory)), U.badge(client.status || 'Ativo'), projectCount(client), demands(client).length, A.ownerStack(client.ownerIds),
      ...(financial ? [client.value === '' || client.value == null ? '—' : money(client.value), prettyDate(pending(client)[0]?.due)] : [])
    ]));
    const cards = rows => `<div class="card-grid">${rows.map(client => `<article class="panel record-card">
      <div class="between"><div class="identity">${U.avatar(client.name, client.logoData)}<div>${U.link('client-open', client.name, client.id, displayType(client.clientCategory))}</div></div>${U.badge(client.status || 'Ativo')}</div>
      <p class="muted">${esc(client.service || 'Sem serviços cadastrados')}</p><dl class="record-meta">${part('Projetos ativos', projectCount(client))}${part('Demandas abertas', demands(client).length)}
        ${financial ? part('Valor contratado', client.value === '' || client.value == null ? '—' : money(client.value)) + part('Próximo pagamento', prettyDate(pending(client)[0]?.due)) : ''}</dl>
      <div class="between">${A.ownerStack(client.ownerIds)}${U.action('client-open','Abrir cliente','arrow',{ id:client.id,className:'ghost' })}</div></article>`).join('')}</div>`;
    const filter = `<div class="filter-bar"><label class="field filter-search"><span>Buscar cliente</span><input data-client-filter="client-query" data-focus="client-query" value="${esc(query)}"></label>
    <label class="field"><span>Ordenar por</span><select data-client-filter="client-sort">${U.options([['name','Nome'], ['recent','Mais recentes']], sort)}</select></label></div>`;
    function group(id, title, rows, empty, action = '') {
      const content = rows.length
        ? mode === 'cards' ? cards(rows) : `<div class="panel table-panel">${list(rows)}</div>`
        : `<div class="panel">${U.empty(empty, '', 'clients', action)}</div>`;
      return U.recordSection(title,content,{ id,count:rows.length,preference:'client-collapsed' });
    }
    const closed = client => D.norm(client.status) === 'encerrado';
    const active = group('client-active','Clientes ativos',items.filter(client=>!closed(client)),'Nenhum cliente ativo.',
      !query && !items.length ? U.action('client-new','Cadastrar cliente','plus') : '');
    const ended = group('client-ended','Clientes encerrados',items.filter(closed),'Nenhum cliente encerrado.');
    return U.page('Clientes', U.tabs('client-mode', [['cards','Cards','grid'],['list','Tabela','list']], mode, 'Exibição dos clientes') + '<div class="stack client-content">' + filter
      + `<div class="stack record-groups">${active}${ended}</div></div>`,
    U.action('client-new','Novo cliente','plus',{ className:'primary' }));
  }
  function clientFinance(client) {
    const incomes = D.forClient(db, db.incomes, client.id);
    const expenses = D.forClient(db, db.expenses, client.id);
    const rows = [...incomes.map(item => [item, 'income-edit']), ...expenses.map(item => [item, 'expense-edit'])].sort(([a],[b]) => (b.due || '').localeCompare(a.due || ''));
    return U.panel('Lançamentos do cliente', U.table(['Descrição','Vencimento','Status','Valor'], rows.map(([item, action]) => [
      U.link(action,item.description,item.id), prettyDate(item.due), U.badge(item.status), money(item.value)
    ]), U.empty('Nenhum lançamento vinculado.')), U.action('client-charge','Gerar nota de cobrança','receipt',{ id:client.id }));
  }
  function detail(route) {
    const client = D.find(db.clients, route.id);
    if (!client || client.archivedAt) return U.page('Cliente indisponível', U.empty('Este cliente não está disponível.', '', 'clients', U.action('navigate','Voltar para clientes','left',{ value:'clients' })));
    const selected = route.tab || 'overview';
    const available = tabs.filter(([key]) => BowStore.hasFinance() || !['finance','contracts'].includes(key));
    const linkedProjects = projects(client), openDemands = demands(client);
    const history = D.active(db.activity).filter(item => String(item.targetId) === String(client.id) || openDemands.some(row => String(row.id) === String(item.targetId))
      || linkedProjects.some(row => String(row.id) === String(item.targetId))).sort((a,b) => b.time.localeCompare(a.time));
    const contents = {
      overview: () => `<div class="overview-grid">${U.panel('Projetos', BowDashboard.projectList(linkedProjects.slice(0,6)), U.action('project-new-for-client','Novo projeto','plus',{ id:client.id,className:'ghost' }))}
        ${U.panel('Demandas abertas',BowDashboard.demandList(openDemands.slice(0,6),'Nenhuma demanda aberta.'), U.action('demand-new-for-client','Nova demanda','plus',{ id:client.id,className:'ghost' }))}</div>`,
      data: () => U.panel('Informações cadastrais', `<dl class="record-meta">${part('Parceria', esc(displayType(client.clientCategory)))}${part('Início',prettyDate(client.startDate))}${part('Responsáveis',A.ownerStack(client.ownerIds))}${part('Serviços',esc(client.service || '—'))}
        ${BowStore.hasFinance() ? part('Contato',esc(client.contact || '—'))+part('WhatsApp',esc(client.phone || '—'))+part('E-mail',esc(client.email || '—'))+part('CNPJ',esc(client.cnpj || '—')) : ''}</dl>`),
      briefings: () => BowBriefings.clientPanel(client),
      projects: () => U.panel('Projetos do cliente', BowDashboard.projectList(linkedProjects), U.action('project-new-for-client','Novo projeto','plus',{ id:client.id })),
      demands: () => U.panel('Quadro de demandas', BowDashboard.demandList(D.forClient(db,db.services,client.id), 'Nenhuma demanda vinculada.'), `<div class="toolbar">${U.action('demand-filter','Abrir quadro','arrow',{ value:`client:${client.id}` })}${U.action('schedule-tools','Cronograma','calendar',{ id:client.id })}</div>`),
      finance: () => clientFinance(client),
      contracts: () => U.panel('Contrato', client.contractPdfData || client.contractPdfUrl ? `<div class="between"><strong>${esc(client.contractPdfName || 'Contrato cadastrado')}</strong>${U.action('contract-open','Abrir contrato','receipt',{ id:client.id })}</div>` : U.empty('Nenhum contrato anexado.', '', 'receipt', U.action('client-edit','Anexar contrato','upload',{ id:client.id }))),
      files: () => U.panel('Arquivos dos projetos', linkedProjects.some(project => D.list(project.files).length) ? linkedProjects.filter(project => D.list(project.files).length).map(project => `<section class="stack client-file-list"><h3>${esc(project.name)}</h3>${BowProjects.fileRows(project, false)}</section>`).join('') : U.empty('Nenhum arquivo de projeto vinculado.', '', 'folder')),
      history: () => U.panel('Atividade do cliente', BowDashboard.activityList(history))
    };
    return U.page(client.name, `<div class="stack"><div class="panel between"><div class="identity">${U.avatar(client.name,client.logoData,'large')}<div><strong>${esc(client.service || displayType(client.clientCategory))}</strong><small>${esc(displayType(client.clientCategory))}${client.startDate ? ` · Desde ${prettyDate(client.startDate)}` : ''}</small></div></div>${U.badge(client.status || 'Ativo')}</div>
      ${U.tabs('client-tab',available, available.some(([key]) => key === selected) ? selected : 'overview','Seções do cliente')}${(available.some(([key]) => key === selected) ? contents[selected] : contents.overview)()}</div>`,
    `${U.action('navigate','Clientes','left',{ value:'clients',className:'ghost' })}${U.action('client-edit','Editar cliente','edit',{ id:client.id })}${U.action('briefing-new-for-client','Enviar briefing','send',{ id:client.id })}${U.action('agents-summary','Resumir cliente','sparkles',{id:client.id,value:'client',className:'ghost'})}
    ${A.canRemove('clients') ? U.action('privacy-record','Dados pessoais','user',{id:client.id,value:'clients'}) + U.action('client-delete','Excluir cliente','trash',{id:client.id,className:'danger'}) : ''}`);
  }
  A.register('clients', route => route.id ? detail(route) : listPage());
  A.handle('client-open', id => { document.querySelector('#recordDialog').close(); A.go('clients',id); });
  A.handle('client-tab', (_, tab) => A.go('clients',A.route.id,tab));
  A.handle('client-new', () => editor());
  A.handle('client-edit', id => editor(id));
  A.handle('client-mode', (_, mode) => { A.setPref('client-mode',mode); A.refresh(); });
  A.handle('client-delete', async (id,_,button) => { if (await A.remove('clients',id,button)) A.go('clients'); });
  A.handle('contract-open', id => openContractViewer(id));
  A.handle('client-charge', id => quickChargeClient(id));
  const root = document.querySelector('#view');
  ['input','change'].forEach(type => root.addEventListener(type, event => {
    const filter = event.target.dataset.clientFilter;
    if (filter && (event.target.tagName === 'SELECT') === (type === 'change')) { A.setPref(filter,event.target.value); A.refresh(); }
  }));
})();
