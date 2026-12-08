'use strict';

const BowFinance = (() => {
  const A = BowApp, D = BowDomain, U = UI, B = BowDashboard;
  const pro = 'Pagamento Pró-labore';
  const category = ['Tráfego Pago','Ferramentas','Operacional','Fixo','Marketing','Impostos',pro,'Outros'];
  const methods = ['Pix','Transferência','Cartão','Boleto','Dinheiro','Conta Corrente','Outro'];
  const specs = { income:['incomes','Conta a receber','Recebido'], expense:['expenses','Despesa','Pago'], cash:['cashEntries','Movimentação',''] };
  const bankYield = item => item.source === 'cash' && item.category === D.BANK_YIELD;

  function editor(type, id, preset = {}) {
    if (!BowStore.hasFinance()) return;
    const [collection,label,confirmed] = specs[type];
    const item = D.find(db[collection],id) || {};
    const cash = type === 'cash', income = type === 'income', expense = type === 'expense';
    const currentClient = D.clientOf(db,item)?.id ?? preset.clientId ?? '';
    const currentType = item.type || preset.direction || 'in';
    const description = `${id ? 'Editar' : 'Nova'} ${label.toLowerCase()}`;
    const choices = [...new Set([...category,item.category].filter(Boolean))];
    const form = U.form({
      title:cash && !id ? currentType === 'in' ? 'Entrada manual' : 'Saída manual' : description,
      actions:id ? U.action(`${type}-delete`,'Excluir lançamento','trash',{id,className:'danger'}) : '',
      fields: U.input('Descrição','description',{ span:true, value:item.description })
      + (cash ? U.input('Tipo de movimento','type',{ choices:[['in','Entrada'],['out','Saída']],value:currentType }) : U.input('Cliente','clientId',{ choices:A.clientChoices(),value:currentClient,optional:true }))
      + (cash ? '' : U.input('Projeto','projectId',{ choices:A.projectChoices(currentClient),value:item.projectId || preset.projectId,optional:true }))
      + (expense ? U.input('Categoria','category',{ choices,value:item.category || preset.category || 'Operacional' })
        + U.input('Sócio','partnerName',{ choices:[['','Selecione'], ...[...new Set([...D.active(db.partners).map(person => person.name),item.partnerName].filter(Boolean))]],value:item.partnerName,optional:true }) : '')
      + U.input(cash ? 'Data da movimentação' : 'Vencimento','due',{ type:'date',value:(cash ? item.date : item.due) || preset.date || D.nowDay() })
      + U.input('Valor (R$)','value',{ type:'number',min:.01,step:.01,value:item.value })
      + U.input('Meio de pagamento','method',{ choices:[...new Set([...methods,item.method].filter(Boolean))],value:item.method || 'Pix' })
      + (!cash ? U.input('Status','status',{ choices:['Pendente',confirmed],value:item.status || 'Pendente' })
        + U.input('Data de confirmação','paidAt',{ type:'date',value:item.paidAt,optional:true,hint:'Preencha se a data efetiva for diferente da data de hoje.' }) : ''),
      save:async fields => {
        const description = fields.description.trim();
        if (!description) throw new Error('Informe uma descrição.');
        if (!cash) A.validateProject(fields.projectId,fields.clientId);
        if (expense && fields.category === pro && !fields.partnerName) throw new Error('Selecione o sócio que recebeu o pró-labore.');
        await A.save(data => {
          const current = D.editable(data[collection],id);
          const record = current || { id:D.rowId(),createdAt:new Date().toISOString() };
          const client = D.find(data.clients,fields.clientId);
          Object.assign(record,{description,value:Number(fields.value),method:fields.method});
          if (cash) Object.assign(record,{type:fields.type,date:fields.due});
          else {
            const previous = record.status;
            const previousDue = record.due;
            Object.assign(record,{
              clientId:client?.id || '',projectId:fields.projectId,due:fields.due,status:fields.status,
              paidAt:fields.status === confirmed ? fields.paidAt || (previous === confirmed ? record.paidAt || previousDue : D.nowDay()) : ''
            });
            if (income) record.client = client?.name || (item.clientId ? '' : item.client || '');
            if (expense) Object.assign(record,{ clientName:client?.name || (item.clientId ? '' : item.clientName || ''),category:fields.category,partnerName:fields.category === pro ? fields.partnerName : '' });
            if (previous !== record.status) record.history = [...D.list(record.history),A.entry(record.status,'',record.id)];
          }
          if (!current) data[collection].push(record);
        },{message:'Lançamento salvo.'});
      }
    });
    if (!cash) form.elements.clientId.addEventListener('change',() => {
      form.elements.projectId.innerHTML = U.options(A.projectChoices(form.elements.clientId.value),'');
    });
    if (expense) {
      const apply = () => {
        const partner = form.elements.category.value === pro;
        form.elements.partnerName.closest('label').hidden = !partner;
        form.elements.partnerName.required = partner;
      };
      form.elements.category.addEventListener('change',apply);
      apply();
    }
    if (!cash) {
      const apply = () => { form.elements.paidAt.closest('label').hidden = form.elements.status.value !== confirmed; };
      form.elements.status.addEventListener('change',apply);
      apply();
    }
  }

  async function toggle(type,id) {
    if (!BowStore.hasFinance()) return;
    const [collection,,applied] = specs[type];
    const row = D.find(db[collection],id);
    if (!row || row.archivedAt) throw new Error('Lançamento indisponível.');
    const reversal = row.status === applied;
    if (reversal && !await U.confirm('Estornar lançamento?', 'O lançamento voltará a pendente e o saldo em caixa será atualizado.', 'Estornar')) return;
    await A.save(data => {
      const entity = D.editable(data[collection],id);
      entity.status = reversal ? 'Pendente' : applied;
      entity.paidAt = reversal ? '' : D.nowDay();
      entity.history = [...D.list(entity.history),A.entry(reversal ? 'Estornou a confirmação' : `Confirmou · ${applied}`,'',id)];
    },{optimistic:true,message:reversal ? 'Lançamento estornado.' : 'Lançamento confirmado no caixa.'});
  }

  function partnerEditor(id) {
    if (!BowStore.hasFinance()) return;
    const person = D.find(db.partners,id) || {};
    U.form({
      title:id ? 'Editar sócio' : 'Cadastrar sócio',
      actions:id ? U.action('partner-delete','Excluir sócio','trash',{id,className:'danger'}) : '',
      fields:U.input('Nome','name',{ value:person.name,span:true })+U.input('Cargo','role',{ value:person.role,optional:true })
      +U.input('Competências','skills',{ value:person.skills,optional:true })+U.input('Telefone','phone',{ type:'tel',value:person.phone,optional:true })
      +U.input('E-mail','email',{ type:'email',value:person.email,optional:true })+U.input('CNPJ','cnpj',{ value:person.cnpj,optional:true })
      +U.input('Chave Pix','pix',{ value:person.pix,optional:true })+U.input('Foto','photo',{ type:'file',accept:'image/png,image/jpeg,image/webp',optional:true,span:true }),
      save:async fields => {
        const name = fields.name.trim();
        if (!name || D.active(db.partners).some(row => String(row.id) !== String(id) && D.norm(row.name) === D.norm(name))) throw new Error('Informe um nome único.');
        const picture = fields.photo?.size ? (await processMediaFile(fields.photo,400)).data : '';
        if (picture && !safeImage(picture)) throw new Error('Selecione uma imagem compatível.');
        const {photo,...values} = fields;
        await A.save(data => {
          const row = D.editable(data.partners,id) || { id:D.rowId() };
          const previous = row.name;
          Object.assign(row,values,{name,...(picture ? {photoData:picture} : {})});
          if (!id) data.partners.push(row);
          const teamId = `p-${row.id}`;
          const member = D.find(data.team,teamId);
          const pub = {id:teamId,name,role:row.role,skills:row.skills,...(row.photoData ? {photoData:row.photoData} : {})};
          if (member) Object.assign(member,pub); else data.team.push(pub);
          if (previous && previous !== name) data.expenses.filter(expense => expense.category === pro && D.norm(expense.partnerName) === D.norm(previous)).forEach(expense=>{ expense.partnerName=name; });
        },{message:'Sócio salvo.'});
      }
    });
  }

  async function legacyPartner(id) {
    if (!BowStore.hasFinance()) return;
    const item = D.find(db.partners,id);
    if (!item || !Number(item.value)) return;
    if (!await U.confirm('Converter valor anterior?', 'O valor será transferido para um lançamento de pró-labore.', 'Converter')) return;
    await A.save(data => {
      const person = D.find(data.partners,id);
      if (!person || !Number(person.value)) throw new Error('Valor anterior indisponível.');
      const due = person.date || D.nowDay();
      if (data.expenses.some(row => !row.archivedAt && row.category === pro && D.norm(row.partnerName) === D.norm(person.name) && row.due === due && D.euro(row.value) === D.euro(person.value))) {
        throw new Error('Existe um lançamento equivalente. Confira o histórico de pró-labore.');
      }
      person.legacyBalance = { value:person.value,status:person.status || '',date:person.date || '',method:person.method || '',ref:person.ref || '', disposition:'Convertido' };
      data.expenses.push({
        id:D.rowId(), description:person.ref ? `Pró-labore (${person.ref})` : `Pró-labore de ${person.name}`, category:pro, partnerName:person.name, due,
        method:person.method || 'Pix', value:Number(person.value), status:person.status === 'Pago' ? 'Pago' : 'Pendente', paidAt:person.status === 'Pago' ? due : ''
      });
      person.value = ''; person.status = '';
    });
  }
  function deleteLegacyValue(id, _, button) {
    if (!BowStore.hasFinance()) return;
    const item = D.find(db.partners,id);
    if (!item || !Number(item.value)) return;
    return A.confirmDeletion(`Valor anterior de ${item.name}`, data => {
      const person = D.find(data.partners,id);
      if (!person || !Number(person.value)) throw new Error('Valor anterior indisponível.');
      for (const field of ['value','status','date','method','ref']) delete person[field];
    },{button});
  }

  function signedList(type, items) {
    const income = type === 'income';
    const name = item => D.clientOf(db,item)?.name || item.client || item.clientName || '—';
    return U.table(['Descrição',income ? 'Cliente' : 'Categoria','Vencimento','Meio','Valor','Status','Ações'],items.map(item => [
      U.link(`${type}-edit`,item.description,item.id,D.find(db.projects,item.projectId)?.name || ''),
      esc(income ? name(item) : [item.category, item.category === pro ? item.partnerName : (name(item) === '—' ? '' : name(item))].filter(Boolean).join(' · ')),
      `<div>${prettyDate(item.due)}${item.due && item.due < D.nowDay() && item.status === 'Pendente' ? `<div>${U.badge('Atrasado')}</div>` : ''}</div>`,
      esc(item.method || '—'),`<strong class="numeric">${money(item.value)}</strong>`,U.badge(item.status || 'Pendente'),
      `<div class="toolbar">${U.action(`${type}-toggle`,item.status === specs[type][2] ? 'Estornar' : income ? 'Receber' : 'Pagar', item.status === specs[type][2] ? 'refresh' : 'check',{id:item.id})}
      ${income ? U.action('invoice-from','Nota de cobrança em PDF','receipt',{id:item.id,iconOnly:true,className:'ghost'}) : ''}
      ${U.action(`${type}-delete`,'Excluir lançamento','trash',{id:item.id,iconOnly:true,className:'ghost'})}</div>`
    ]),U.empty(income ? 'Nenhuma conta a receber.' : 'Nenhuma despesa lançada.','','wallet'));
  }
  function accounts(type) {
    const income = type === 'income';
    const [,label,confirmed] = specs[type];
    const filter = A.pref(`${type}-status`,'');
    const items = D.active(db[specs[type][0]]).filter(item => !filter || (filter === 'late' ? item.status !== confirmed && item.due && item.due < D.nowDay() : item.status === filter))
      .sort((a,b) => (b.due || '').localeCompare(a.due || ''));
    return U.page(income ? 'Contas a receber' : 'Despesas', `<div class="stack"><div class="filter-bar"><label class="field"><span>Status</span><select data-fin-filter="${type}-status">${U.options([['','Todos'],'Pendente',confirmed,['late','Atrasados']],filter)}</select></label></div>
      <section class="panel table-panel">${signedList(type,items)}</section></div>`,
      `${income ? U.action('invoice-new','Nota de cobrança','receipt') : ''}${U.action(`${type}-new`,income ? 'Lançar conta a receber' : 'Nova despesa','plus',{className:'primary'})}`);
  }
  function cash() {
    const f = D.financially(db);
    return U.page('Caixa e extrato',`<div class="stack"><div class="stats">
      ${B.metric('Saldo em caixa',money(f.balance),'Movimentações confirmadas','wallet',null,{hero:true})}
      ${B.metric('Entradas efetivadas',money(f.entryTotal),'Recebimentos e entradas manuais','downLeft')}
      ${B.metric('Saídas efetivadas',money(f.expenseTotal),'Despesas e saídas manuais','upRight')}
      ${B.metric('Pró-labore pago',money(f.proLaboreTotal),'Registrado em despesas','receipt')}</div>
      ${U.panel('Extrato',U.table(['Data','Origem','Descrição','Meio','Impacto','Ações'],f.movements.map(item => [
        prettyDate(item.date),esc(bankYield(item) ? D.BANK_YIELD : item.source === 'cash' ? 'Movimento manual' : item.source === 'income' ? 'Recebimento' : item.category === pro ? 'Pró-labore' : 'Despesa'),
        U.link(`${item.source}-edit`,item.description,item.id),esc(item.method || '—'),
        `<b class="${item.direction === 'in' ? 'positive' : 'negative'}">${item.direction === 'in' ? '+' : '−'} ${money(item.value)}</b>`,
        `<div class="toolbar">${item.source === 'cash' ? '' : U.action(`${item.source}-toggle`,'Estornar','refresh',{id:item.id})}
        ${U.action(`${item.source}-delete`,'Excluir lançamento','trash',{id:item.id,iconOnly:true,className:'ghost'})}</div>`
      ]),U.empty('Nenhuma movimentação confirmada.','','wallet'),'Extrato de caixa'),U.action('cash-export','Exportar extrato','download'),'table-panel')}
    </div>`,`${U.action('cash-in','Entrada manual','plus',{className:'primary'})}${U.action('cash-out','Saída manual','upRight')}`);
  }
  function groups(rows,key) {
    const amounts = new Map();
    for (const row of rows) { const found = key(row); amounts.set(found,(amounts.get(found) || 0) + D.euro(row.value)); }
    return [...amounts].sort((a,b) => b[1]-a[1]).map(([name,cents]) => [name,cents / 100]);
  }
  const groupTable = table => U.table(['Categoria','Recebido'],table.map(([name,value]) => [esc(name),money(value)]),U.empty('Nenhum recebimento no período.','','chart'));
  function overview() {
    const period = B.financialPeriod('finance-period'), { start,end } = B.monthRange(period), f = D.financially(db,start,end);
    const chart = B.monthSeries(f,start,end);
    const sources = [{key:'inflow',label:'Entradas efetivadas'},{key:'outflow',label:'Saídas efetivadas'}];
    const received = f.movements.filter(item => item.source === 'income' && item.date >= start && item.date <= end);
    const byClient = groups(received,item => D.clientOf(db,item)?.name || item.client || 'Sem cliente');
    const byService = groups(received,item => item.serviceCategory || D.find(db.projects,item.projectId)?.category || D.clientOf(db,item)?.service || 'Serviço não classificado');
    const summaries = `<div class="two-col">${U.panel('Receitas por cliente',groupTable(byClient),'','table-panel')}${U.panel('Receitas por serviço',groupTable(byService),'','table-panel')}</div>`;
    const paid = f.pendingIncome.filter(item => item.due && item.due < D.nowDay());
    const due = f.pendingExpense.filter(item => item.due && item.due < D.nowDay());
    return U.page('Visão financeira',`<div class="stack">
      <div class="stats">
        ${B.metric('Saldo em caixa',money(f.balance),'Entradas e saídas confirmadas','wallet','navigate',{ value:'cash',hero:true })}
        ${B.metric('Receita no período',money(f.monthlyIncome),'Recebimentos confirmados','downLeft','navigate',{value:'receivables'})}
        ${B.metric('Despesas no período',money(f.monthlyExpense),'Inclui pró-labore pago','upRight','navigate',{value:'expenses'})}
        ${B.metric('Receita recorrente',money(f.recurring),'Contratos recorrentes ativos','receipt','navigate',{value:'clients'})}</div>
      ${U.panel('Fluxo de caixa',B.chart(chart,sources,'Fluxo de caixa'),'','chart-panel')}
      <div class="stats">
        ${B.metric('A receber',money(f.receivable),`${paid.length} em atraso`, 'downLeft','navigate',{value:'receivables'})}
        ${B.metric('A pagar',money(f.payable),`${due.length} em atraso`, 'upRight','navigate',{value:'expenses'})}
        ${B.metric('Saldo projetado',money(f.projected),'Considera as pendências previstas','chart')}
        ${B.metric('Pró-labore pago',money(f.proLaboreTotal),'Histórico total','user','navigate',{value:'partners'})}</div>
      ${summaries}</div>`,`${B.periodField('finance-period',period)}${U.action('navigate','Relatórios','arrow',{value:'reports'})}`);
  }
  function partners() {
    const people = D.active(db.partners);
    const filter = A.pref('pro-filter','');
    const payments = D.active(db.expenses).filter(item => item.category === pro && (!filter || item.partnerName === filter)).sort((a,b)=>(b.due||'').localeCompare(a.due||''));
    const summary = people.map(person => {
      const rows = D.active(db.expenses).filter(item => item.category === pro && D.norm(item.partnerName) === D.norm(person.name));
      return `<article class="panel stack"><div class="identity">${U.avatar(person.name,person.photoData,'large round')}<div><h3>${esc(person.name)}</h3><small>${esc(person.role || 'Sócio')}</small></div></div>
        <dl class="record-meta"><div><dt>Pago</dt><dd>${money(D.sum(rows.filter(row=>row.status === 'Pago')))}</dd></div><div><dt>Pendente</dt><dd>${money(D.sum(rows.filter(row=>row.status !== 'Pago')))}</dd></div></dl>
        ${person.skills ? `<p class="muted">${esc(person.skills)}</p>` : ''}<div class="toolbar">${U.action('partner-edit','Editar','edit',{id:person.id})}${U.action('partner-delete','Excluir sócio','trash',{id:person.id,iconOnly:true,className:'ghost'})}</div>
        ${Number(person.value) ? `<div class="inline-notice"><p>Valor anterior de ${money(person.value)} disponível para conversão.</p><div class="toolbar">${U.action('partner-convert','Converter em lançamento','refresh',{id:person.id})}${U.action('partner-clear','Excluir valor','trash',{id:person.id,className:'danger'})}</div></div>` : ''}</article>`;
    }).join('');
    return U.page('Pró-labore',`<div class="stack">${summary ? `<div class="card-grid">${summary}</div>` : ''}${U.panel('Histórico de pró-labore',signedList('expense',payments),
      `<label class="field"><span class="sr-only">Filtrar por sócio</span><select data-fin-filter="pro-filter">${U.options([['','Todos os sócios'], ...[...new Set([...people.map(item => item.name), ...D.active(db.expenses).filter(row=>row.category === pro).map(row=>row.partnerName)].filter(Boolean))]],filter)}</select></label>`,'table-panel')}</div>`,
      `${U.action('partner-new','Cadastrar sócio','user')}${U.action('pro-new','Lançar pró-labore','plus',{className:'primary'})}`);
  }
  const cells = items => items.map(row => [row.date,bankYield(row) ? D.BANK_YIELD : row.source,row.direction === 'in' ? 'Entrada' : 'Saída',row.description,row.method,row.direction === 'in' ? row.value : -row.value]);
  const exportCash = (scope = '',rows = D.financially(db).movements) => U.csv(`${scope ? 'Relatorio-' + scope : 'Extrato-caixa'}.csv`,[['Data','Origem','Tipo','Descrição','Meio','Valor'],...cells(rows)]);
  function reportData() {
    const month = B.period('report-period');
    return {
      month,
      demands: D.active(db.services).filter(row => D.asMonth(row.date) === month),
      projects: D.active(db.projects).filter(row => D.asMonth(row.endDate) === month)
    };
  }
  function reports() {
    const { demands, projects, month } = reportData();
    const counts = [...D.STATUSES, 'Cancelado'].map(status => [U.badge(status), demands.filter(row => D.status(row) === status).length]);
    const flow = BowStore.hasFinance() ? D.financially(db).movements.filter(item => D.asMonth(item.date) === month) : [];
    return U.page('Relatórios', `<div class="stack"><div class="two-col">
      ${U.panel('Demandas por prazo', U.table(['Status','Demandas'], demands.length ? counts : [], U.empty('Nenhuma demanda com prazo no período.', '', 'tasks')), U.action('report-demands','Exportar CSV','download'), 'table-panel')}
      ${U.panel('Entregas de projetos', B.projectList(projects), U.action('report-projects','Exportar CSV','download'))}</div>
      ${BowStore.hasFinance() ? U.panel('Extrato mensal', `<p class="muted">${flow.length} movimentações confirmadas no período.</p>`, U.action('report-export','Exportar CSV','download')) : ''}</div>`, B.periodField('report-period'));
  }
  A.register('finance',()=>overview());
  A.register('reports',reports);
  A.register('cash',cash);
  A.register('receivables',()=>accounts('income'));
  A.register('expenses',()=>accounts('expense'));
  A.register('partners',partners);
  for (const type of ['income','expense','cash']) {
    A.handle(`${type}-edit`,id=>editor(type,id));
    A.handle(`${type}-new`,(_,date)=>editor(type,null,{date}));
    A.handle(`${type}-delete`,(id,_,button)=>A.remove(specs[type][0],id,button));
    if (type !== 'cash') {
      A.handle(`${type}-toggle`,id=>toggle(type,id));
      A.handle(`${type}-project`,id=>editor(type,null,{projectId:id,clientId:D.find(db.projects,id)?.clientId}));
    }
  }
  A.handle('cash-in',()=>editor('cash',null,{direction:'in'}));
  A.handle('cash-out',()=>editor('cash',null,{direction:'out'}));
  A.handle('pro-new',()=>editor('expense',null,{category:pro}));
  A.handle('partner-new',()=>partnerEditor());
  A.handle('partner-edit',partnerEditor);
  A.handle('partner-delete',(id,_,button)=>A.remove('partners',id,button));
  A.handle('partner-convert',legacyPartner);
  A.handle('partner-clear',deleteLegacyValue);
  A.handle('invoice-new',()=>openInvoiceGenerator({autoRegister:true}));
  A.handle('invoice-from',id=>openInvoiceFromReceivable(id));
  A.handle('cash-export',()=>{ if (BowStore.hasFinance()) exportCash(); });
  A.handle('report-export',()=>{
    if (!BowStore.hasFinance()) return;
    const period = B.period('report-period');
    exportCash(period,D.financially(db).movements.filter(item=>D.asMonth(item.date) === period));
  });
  A.handle('report-demands',()=>{
    const { month, demands }=reportData();
    U.csv(`Demandas-${month}.csv`,[['Demanda','Cliente','Categoria','Prazo','Prioridade','Status'],...demands.map(row=>[row.title,D.clientOf(db,row)?.name || row.client,row.category,row.date,row.priority,D.status(row)])]);
  });
  A.handle('report-projects',()=>{
    const { month, projects }=reportData();
    U.csv(`Projetos-${month}.csv`,[['Projeto','Cliente','Entrega','Status','Progresso (%)'],...projects.map(row=>[row.name,D.clientOf(db,row)?.name,row.endDate,D.projectStatus(row,db.services),D.projectProgress(row,db.services).percent])]);
  });
  document.querySelector('#view').addEventListener('change',event=>{
    const name = event.target.dataset.finFilter;
    if (name) { A.setPref(name,event.target.value); A.refresh(); }
  });
  return { editor };
})();
