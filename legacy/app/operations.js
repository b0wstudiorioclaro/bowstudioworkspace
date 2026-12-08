'use strict';

(() => {
  const A = BowApp, D = BowDomain, U = UI, B = BowDashboard;
  const stopStages = ['Contrato fechado','Perdido'];
  const stages = ['Planejamento','Criação','Revisão','Aprovação','Agendamento'];
  const content = row => Boolean(row.editorial || row.contentType || D.norm(row.category) === 'social media');
  const editorialFormat = row => row.editorial?.type || D.CONTENT_TYPES.find(value=>D.norm(row.contentType).startsWith(D.norm(value))) || 'Feed';
  const editorialStage = row => row.editorial?.publishedAt ? 'Publicação' : stages.includes(row.editorial?.stage) ? row.editorial.stage : row.status === 'Agendado' ? 'Agendamento' : row.status === 'Aguardando aprovação' ? 'Aprovação' : 'Planejamento';
  const editorialDate = row => (row.editorial?.publishedAt || row.editorial?.scheduledAt || row.date || '').slice(0,10);
  const filterClient = (name,value) => `<label class="field"><span>Cliente</span><select data-operation-filter="${name}">${U.options([['','Todos'],...A.clientChoices().slice(1)],value)}</select></label>`;
  const dataPill = (label,value) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
  const calendarClient = () => A.availableClientId(A.pref('social-client',''));
  function socialItems() {
    const clientId = calendarClient();
    return D.active(db.services).filter(row=>content(row) && row.status !== 'Cancelado' && (!clientId || String(D.clientOf(db,row)?.id) === clientId));
  }
  function socialPage() {
    const current = BowCalendar.read('social');
    const month = current.slice(0,7);
    const mode = A.pref('social-mode','calendar');
    const all = socialItems();
    const items = all.filter(row=>D.asMonth(editorialDate(row)) === month || !editorialDate(row)).sort((a,b)=>editorialDate(a).localeCompare(editorialDate(b)));
    const body = mode === 'calendar'
      ? BowCalendar.calendar('month',current,all.filter(editorialDate).map(row=>({ type:'publication',id:row.id,date:editorialDate(row),time:(row.editorial?.scheduledAt || row.editorial?.publishedAt || '').slice(11,16) || row.time,label:row.title })),'social')
      : mode === 'pipeline' ? `<div class="kanban" role="region" tabindex="0" aria-label="Fluxo editorial">${D.EDITORIAL_STAGES.map(stage=>{
        const current=items.filter(row=>editorialStage(row) === stage);
        return `<section class="lane"><div class="between">${U.badge(stage)}<small>${current.length}</small></div>${current.map(row=>`<article class="kanban-card">${U.link('social-open',row.title,row.id,`${BowDemands.clientName(row)} · ${editorialFormat(row)}`)}<small>${prettyDate(editorialDate(row))}</small></article>`).join('')}</section>`;
      }).join('')}</div>` : U.panel('Planejamento mensal',U.table(['Conteúdo','Cliente','Formato','Etapa','Data'],items.map(row=>[
        U.link('social-open',row.title,row.id),esc(BowDemands.clientName(row)),esc(editorialFormat(row)),U.badge(editorialStage(row)),prettyDate(editorialDate(row))
      ]),U.empty('Nenhum conteúdo programado.','','image')),'','table-panel');
    return U.page('Social Media',`<div class="stack">${U.tabs('social-mode',[['calendar','Calendário editorial','calendar'],['pipeline','Fluxo editorial','board'],['list','Planejamento mensal','list']],mode,'Exibição editorial')}
      <div class="between">${BowCalendar.nav('social',current,'month')}${filterClient('social-client',calendarClient())}</div>${body}</div>`,
      `${U.action('social-pdf','Exportar cronograma','download')}${U.action('social-new','Planejar conteúdo','plus',{ id:calendarClient() || null,className:'primary' })}`);
  }
  function showSocial(id) {
    const row = D.find(db.services,id);
    if (!row || row.archivedAt) throw new Error('Conteúdo indisponível.');
    const info = row.editorial || {};
    const href = safeUrl(info.referenceUrl || row.reference);
    U.detail(row.title,`<div class="stack"><div class="between"><strong>${esc(BowDemands.clientName(row))} · ${esc(editorialFormat(row))}</strong>${U.badge(editorialStage(row))}</div>
      <dl class="record-meta">${dataPill('Previsão',info.scheduledAt ? prettyDate(info.scheduledAt.slice(0,10)) + ' às ' + info.scheduledAt.slice(11,16) : '—')}
      ${dataPill('Publicação registrada',info.publishedAt ? prettyDate(info.publishedAt.slice(0,10)) + ' às ' + info.publishedAt.slice(11,16) : '—')}
      ${dataPill('Aprovação',info.approval || 'Pendente')}</dl>
      ${row.notes ? `<div class="panel stack"><h3>Briefing</h3><p class="multiline">${esc(row.notes)}</p></div>` : ''}
      ${info.copy ? `<div class="panel stack"><h3>Copy</h3><p class="multiline">${esc(info.copy)}</p></div>` : ''}
      ${info.caption ? `<div class="panel stack"><h3>Legenda</h3><p class="multiline">${esc(info.caption)}</p></div>` : ''}
      ${href ? `<a class="text-button" href="${esc(href)}" target="_blank" rel="noopener noreferrer">Abrir referência</a>` : ''}
      <div class="toolbar">${U.action('demand-open','Abrir demanda','tasks',{id})}${U.action('social-edit','Editar conteúdo','edit',{id})}
      ${info.publishedAt ? '' : U.action('social-publish','Registrar publicação','check',{id,className:'primary'})}
      ${U.action('demand-delete','Excluir conteúdo','trash',{id,className:'danger'})}</div></div>`);
  }
  function editSocial(id,date = '',clientId = '') {
    const row = D.find(db.services,id) || {};
    const info = row.editorial || {};
    const current = editorialStage(row);
    U.form({
      title:id ? 'Editar conteúdo' : date ? 'Agendar conteúdo' : 'Planejar conteúdo',
      actions:id ? U.action('demand-delete','Excluir conteúdo','trash',{id,className:'danger'}) : '',
      fields:U.input('Título','title',{value:row.title,span:true})+U.input('Cliente','clientId',{choices:A.clientChoices(),optional:true,value:D.clientOf(db,row)?.id || clientId || calendarClient()})
        +U.input('Responsáveis','ownerIds',{type:'multiple',choices:A.owners(),value:D.getOwners(row),optional:true,span:true})
        +U.input('Formato','type',{choices:D.CONTENT_TYPES,value:editorialFormat(row)})
        +U.input('Etapa editorial','stage',{choices:[...stages,...(info.publishedAt ? ['Publicação'] : [])],value:info.publishedAt ? 'Publicação' : id ? current : date ? 'Agendamento' : 'Planejamento'})
        +U.input('Aprovação','approval',{choices:['Pendente','Aprovado','Ajustes solicitados'],value:info.approval || 'Pendente'})
        +U.input('Data e hora planejadas','scheduledAt',{type:'datetime-local',value:info.scheduledAt || (date ? `${date}T09:00` : ''),optional:true})
        +U.input('Briefing','notes',{type:'textarea',value:row.notes,optional:true,span:true})
        +U.input('Copy','copy',{type:'textarea',value:info.copy,optional:true,span:true})
        +U.input('Legenda','caption',{type:'textarea',value:info.caption,optional:true,span:true})
        +U.input('Link de referência','referenceUrl',{type:'url',value:info.referenceUrl || row.reference,optional:true,span:true})
        +U.input('Anexo de criação','media',{type:'file',accept:'image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm',optional:true,span:true}),
      save:async (fields,form)=>{
        const title = fields.title.trim();
        const url = safeUrl(fields.referenceUrl);
        if (!title || (fields.referenceUrl && !url)) throw new Error('Informe um título e um link válido se houver referência.');
        if (fields.stage === 'Agendamento' && !fields.scheduledAt) throw new Error('Informe a data e hora do agendamento.');
        const media = fields.media?.size ? await processMediaFile(fields.media) : null;
        if (media && !/^(image\/(?:png|jpeg|webp|gif)|video\/(?:mp4|webm))$/i.test(media.type)) throw new Error('Use um arquivo de imagem ou vídeo compatível.');
        const state = { Planejamento:'Pendente',Criação:'Em andamento',Revisão:'Em andamento',Aprovação:fields.approval === 'Aprovado' ? 'Em andamento' : 'Aguardando aprovação',Agendamento:'Agendado',Publicação:'Concluído' };
        await A.save(data=>{
          const item = D.editable(data.services,id) || {id:D.rowId(),category:'Social Media',priority:'Normal',createdAt:new Date().toISOString()};
          const client = D.find(data.clients,fields.clientId);
          A.validateProject(item.projectId,fields.clientId);
          const nextOwners = form.getAll('ownerIds');
          if (media) Object.assign(item,{mediaData:media.data,mediaType:media.type});
          const hasIndependentDeadline = item.date && item.date !== info.scheduledAt?.slice(0,10);
          Object.assign(item,{title,ownerIds:nextOwners,responsiblePartnerId:nextOwners[0]?.startsWith('p-') ? nextOwners[0].slice(2) : '',notes:fields.notes,clientId:client?.id || '',client:client?.name || '',contentType:fields.type,status:info.publishedAt ? 'Concluído' : state[fields.stage],
            date:hasIndependentDeadline ? item.date : fields.scheduledAt.slice(0,10),time:hasIndependentDeadline ? item.time || '' : fields.scheduledAt.slice(11,16),
            editorial:{ ...info,type:fields.type,stage:info.publishedAt ? 'Publicação' : fields.stage,scheduledAt:fields.scheduledAt,copy:fields.copy,caption:fields.caption,referenceUrl:url,approval:fields.approval }});
          if (!id) data.services.push(item);
          BowDemands.history(item,`Etapa editorial: ${item.editorial.stage}`);
          A.log(data,`${title} · ${item.editorial.stage}`,'social-open',item.id);
        });
      },after:()=>{if(id)showSocial(id);}
    });
  }
  function recordPublication(id) {
    const row = D.find(db.services,id);
    if (!row || row.editorial?.publishedAt) return;
    const localTime = new Date();
    const hour = [localTime.getHours(),localTime.getMinutes()].map(value=>String(value).padStart(2,'0')).join(':');
    U.form({title:'Registrar publicação',detail:'Informe quando o conteúdo foi publicado na plataforma.',
      fields:U.input('Data e hora da publicação','publishedAt',{type:'datetime-local',value:`${D.nowDay()}T${hour}`,span:true}),
      save:async fields=>{
        await A.save(data=>{
          const item = D.find(data.services,id);
          if (!item || item.editorial?.publishedAt) throw new Error('A publicação já foi registrada.');
          item.editorial = { ...item.editorial,type:editorialFormat(item),stage:'Publicação',publishedAt:fields.publishedAt };
          item.status = 'Concluído';
          BowDemands.history(item,'Registrou publicação');
          A.log(data,`Registrou a publicação de ${item.title}`,'social-open',id);
        },{message:'Publicação registrada.'});
      },after:()=>showSocial(id)});
  }

  function leadEditor(id,date) {
    const row = D.find(db.leads,id) || {};
    U.form({title:id ? 'Editar oportunidade' : 'Nova oportunidade',
      actions:id && A.canRemove('leads') ? U.action('lead-delete','Excluir oportunidade','trash',{id,className:'danger'}) : '',
      fields:U.input('Empresa','company',{value:row.company,span:true})+U.input('Contato','contact',{value:row.contact,optional:true})
        +U.input('Serviço de interesse','service',{value:row.service,optional:true})+U.input('Responsável','ownerId',{choices:[['','Sem responsável'],...A.owners()],value:row.ownerId,optional:true})
        +U.input('Etapa','stage',{choices:D.LEAD_STAGES,value:row.stage || D.LEAD_STAGES[0]})+U.input('Próximo contato','nextContact',{type:'date',value:row.nextContact || date,optional:true})
        +U.input('Horário','nextTime',{type:'time',value:row.nextTime,optional:true})
        +(BowStore.hasFinance() ? U.input('Valor estimado (R$)','value',{type:'number',min:0,step:.01,value:row.value,optional:true}) : '')
        +U.input('Observações','notes',{type:'textarea',value:row.notes,optional:true,span:true}),
      save:async fields=>{
        fields.company=fields.company.trim();
        if (!fields.company) throw new Error('Informe a empresa.');
        if (fields.nextTime && !fields.nextContact) throw new Error('Informe a data do próximo contato.');
        if (BowStore.hasFinance() && fields.value !== '') fields.value = Number(fields.value);
        await A.save(data=>{
          const current = D.editable(data.leads,id), item = current || {id:D.uid(),createdAt:new Date().toISOString()};
          const old = item.stage;
          Object.assign(item,fields);
          item.history = [...D.list(item.history),A.entry(old && old !== fields.stage ? `${old} → ${fields.stage}` : id ? 'Atualizou a oportunidade' : 'Criou a oportunidade','lead-open',item.id)];
          if (!current) data.leads.push(item);
          A.log(data,`${item.company} · ${item.stage}`,'lead-open',item.id);
        });
      },after:()=>{if(id)showLead(id);}
    });
  }
  function showLead(id) {
    const item = D.find(db.leads,id);
    if (!item || item.archivedAt) throw new Error('Oportunidade indisponível.');
    const converted = D.find(db.clients,item.clientId);
    U.detail(item.company,`<div class="stack"><div class="between">${U.badge(item.stage)}${U.action('lead-edit','Editar oportunidade','edit',{id})}</div>
    <dl class="record-meta">${dataPill('Contato',item.contact || '—')}${dataPill('Serviço',item.service || '—')}${dataPill('Próximo contato',prettyDate(item.nextContact))}${dataPill('Responsável',D.find(db.team,item.ownerId)?.name || '—')}
      ${BowStore.hasFinance() ? dataPill('Valor estimado',item.value === '' || item.value == null ? '—' : money(item.value)) : ''}</dl>
    ${item.notes ? `<p class="multiline">${esc(item.notes)}</p>` : ''}
    <section class="panel stack"><h3>Histórico</h3>${B.activityList([...D.list(item.history)].reverse().map(event=>({...event,target:''})))}</section>
    <div class="toolbar">${converted ? U.action('client-open','Abrir cliente','arrow',{id:converted.id}) : item.stage === 'Contrato fechado' ? U.action('lead-convert','Converter em cliente','clients',{id,className:'primary'}) : ''}
      ${item.projectId ? U.action('project-open','Abrir projeto','arrow',{id:item.projectId}) : ''}
      ${A.canRemove('leads') ? U.action('privacy-record','Dados pessoais','user',{id,value:'leads'}) + U.action('lead-delete','Excluir oportunidade','trash',{id,className:'danger'}) : ''}</div></div>`);
  }
  function convertLead(id) {
    const item = D.find(db.leads,id);
    if (item?.stage !== 'Contrato fechado' || item.clientId) return;
    U.form({title:'Converter oportunidade',
      fields:U.input('Cliente','clientId',{choices:[['','Usar cadastro com o mesmo nome ou criar cliente'],...A.clientChoices().slice(1)],optional:true,span:true})
        +U.input('Nome do projeto','projectName',{value:item.service,optional:true,span:true,hint:'Deixe em branco para criar somente o vínculo com o cliente.'}),
      submit:'Converter',save:async fields=>{
        await A.save(data=>{
          const lead = D.find(data.leads,id);
          if (!lead || lead.stage !== 'Contrato fechado' || lead.clientId) throw new Error('Esta oportunidade já foi convertida ou mudou de etapa.');
          let client = fields.clientId ? D.find(data.clients,fields.clientId) : data.clients.find(row=>D.norm(row.name) === D.norm(lead.company));
          if (client?.archivedAt) throw new Error('Restaure o cadastro arquivado antes de associar a oportunidade.');
          if (!client) {
            client = {id:D.rowId(),name:lead.company,service:lead.service || '',status:'Ativo',clientCategory:'Projeto',startDate:D.nowDay(),createdAt:new Date().toISOString(),ownerIds:lead.ownerId ? [lead.ownerId] : []};
            data.clients.push(client);
          }
          const name = fields.projectName.trim();
          if (name) {
            let project = D.active(data.projects).find(row=>String(row.clientId) === String(client.id) && D.norm(row.name) === D.norm(name));
            if (!project) {
              project = {id:D.uid(),name,clientId:client.id,category:lead.service || 'Outro',status:'Planejado',priority:'Normal',startDate:D.nowDay(),ownerIds:lead.ownerId ? [lead.ownerId] : [],createdAt:new Date().toISOString()};
              data.projects.push(project);
            }
            lead.projectId = project.id;
          }
          lead.clientId = client.id;
          lead.history = [...D.list(lead.history),A.entry(`Cliente vinculado: ${client.name}`,'client-open',client.id)];
          A.log(data,`Converteu ${lead.company} em cliente`,'client-open',client.id);
        },{message:'Oportunidade convertida.'});
      },after:()=>showLead(id)});
  }
  function crm() {
    const rows = D.active(db.leads);
    const search = A.pref('crm-search','');
    const items = rows.filter(item=>D.norm([item.company,item.service,item.contact].join(' ')).includes(D.norm(search)));
    const mode = A.pref('crm-mode','board');
    const panel = mode === 'list' ? U.panel('Oportunidades',U.table(['Empresa','Serviço','Etapa','Próximo contato','Responsável',...(BowStore.hasFinance() ? ['Valor estimado'] : [])],items.map(item=>[
      U.link('lead-open',item.company,item.id,item.contact),esc(item.service || '—'),U.badge(item.stage),prettyDate(item.nextContact),A.ownerStack(item.ownerId ? [item.ownerId] : []),
      ...(BowStore.hasFinance() ? [item.value === '' || item.value == null ? '—' : money(item.value)] : [])
    ]),U.empty('Nenhuma oportunidade.','','funnel')),'','table-panel')
      : `<div class="kanban" role="region" tabindex="0" aria-label="Funil comercial">${D.LEAD_STAGES.map(stage=>{
        const all=items.filter(item=>item.stage === stage);
        return `<section class="lane"><div class="between">${U.badge(stage)}<small>${all.length}</small></div>${all.map(item=>`<article class="kanban-card stack">${U.link('lead-open',item.company,item.id,item.service)}
          <div class="between"><small>${prettyDate(item.nextContact)}</small>${BowStore.hasFinance() && item.value != null && item.value !== '' ? `<strong>${money(item.value)}</strong>` : ''}</div>${A.ownerStack(item.ownerId ? [item.ownerId] : [])}</article>`).join('')}</section>`;
      }).join('')}</div>`;
    return U.page('CRM Comercial',`<div class="stack">${U.tabs('crm-mode',[['board','Funil','board'],['list','Lista','list']],mode,'Exibição comercial')}
      <div class="filter-bar"><label class="field filter-search"><span>Buscar oportunidade</span><input data-focus="crm-search" id="crmSearch" value="${esc(search)}"></label></div>
      ${rows.length ? panel : U.panel('Oportunidades',U.empty('Nenhuma oportunidade cadastrada.','','funnel',U.action('lead-new','Cadastrar oportunidade','plus')))}</div>`,U.action('lead-new','Nova oportunidade','plus',{className:'primary'}));
  }

  const platforms = ['Meta Ads','Google Ads','LinkedIn Ads','TikTok Ads','Outra'];
  function campaignEditor(id) {
    const item = D.find(db.campaigns,id) || {};
    const financial = BowStore.hasFinance();
    const count = (label,name) => U.input(label,name,{type:'number',min:0,step:1,value:item[name] ?? '',optional:true});
    U.form({title:id ? 'Editar campanha' : 'Nova campanha',detail:'Informe as métricas apuradas na plataforma para o período.',
      actions:id && A.canRemove('campaigns') ? U.action('campaign-delete','Excluir campanha','trash',{id,className:'danger'}) : '',
      fields:U.input('Campanha','name',{value:item.name,span:true})+U.input('Cliente','clientId',{choices:A.clientChoices({none:false}),value:item.clientId})
        +U.input('Plataforma','platform',{choices:platforms,value:item.platform || platforms[0]})
        +U.input('Início do período','startDate',{type:'date',value:item.startDate || D.nowDay()})+U.input('Fim do período','endDate',{type:'date',value:item.endDate || D.nowDay()})
        +U.input('Status','status',{choices:['Pendente','Ativo','Pausado','Encerrado'],value:item.status || 'Ativo'})
        +(financial ? U.input('Investimento em mídia (R$)','investment',{type:'number',step:.01,min:0,value:item.investment,optional:true})
        +U.input('Orçamento mensal em mídia (R$)','budget',{type:'number',step:.01,min:0,value:item.budget,optional:true}) : '')
        +count('Impressões','impressions')+count('Cliques','clicks')+count('Leads','leads')+count('Conversões','conversions'),
      save:async fields=>{
        fields.name=fields.name.trim();
        if (!fields.name || fields.endDate < fields.startDate) throw new Error('Informe um nome e um período válido.');
        for (const key of ['investment','budget','impressions','clicks','leads','conversions']) if (fields[key] !== undefined && fields[key] !== '') fields[key] = Number(fields[key]);
        if (fields.clicks !== '' && fields.impressions !== '' && fields.clicks > fields.impressions) throw new Error('Os cliques precisam ser menores ou iguais às impressões.');
        await A.save(data=>{
          const row = D.editable(data.campaigns,id) || {id:D.uid(),createdAt:new Date().toISOString()};
          if (D.active(data.campaigns).some(other=>other.id !== id && String(other.clientId) === String(fields.clientId) && other.platform === fields.platform
            && D.norm(other.name) === D.norm(fields.name) && other.startDate <= fields.endDate && other.endDate >= fields.startDate)) throw new Error('Já existe um registro desta campanha com período sobreposto.');
          Object.assign(row,fields,{source:'Cadastro manual'});
          if (!id) data.campaigns.push(row);
          A.log(data,`Atualizou a campanha ${row.name}`,'campaign-edit',row.id);
        });
      }});
  }
  const metricExists = value => value !== '' && value != null;
  const rate = (value,format) => value == null ? '—' : format(value);
  const percent = value => new Intl.NumberFormat('pt-BR',{style:'percent',maximumFractionDigits:2}).format(value);
  function traffic() {
    const client = A.availableClientId(A.pref('traffic-client',''));
    const month = B.period('traffic-period');
    const {start,end} = B.monthRange(month);
    const items = D.active(db.campaigns).filter(row=>(!client || String(row.clientId) === client) && row.startDate <= end && row.endDate >= start);
    const financial = BowStore.hasFinance();
    const total = name => items.some(item=>metricExists(item[name])) ? items.reduce((sum,item)=>sum+Number(item[name] || 0),0) : '';
    const aggregate = items.reduce((weeks,item)=>{
      const index = Math.min(4,Math.max(0,Math.floor((Number(item.endDate.slice(-2))-1)/7)));
      if (D.asMonth(item.endDate) === month) { weeks[index].leads+=Number(item.leads || 0); weeks[index].conversions+=Number(item.conversions || 0); }
      return weeks;
    }, Array.from({length:Math.ceil(Number(end.slice(-2))/7)},(_,index)=>({label:`${index*7+1}–${Math.min(Number(end.slice(-2)),(index+1)*7)}`,leads:0,conversions:0})));
    const summary = `<div class="stats ${financial ? '' : 'three'}">
      ${financial ? B.metric('Investimento em mídia',metricExists(total('investment')) ? money(total('investment')) : '—','Campanhas no período','wallet',null,{hero:true}) : ''}
      ${B.metric('Leads',total('leads') === '' ? '—' : total('leads'),'Informados nas campanhas','target')}
      ${B.metric('Conversões',total('conversions') === '' ? '—' : total('conversions'),'Informadas nas campanhas','check')}
      ${B.metric('CTR',rate(D.trafficMetrics({clicks:total('clicks'),impressions:total('impressions')}).ctr,percent),'Cliques por impressão','chart')}</div>`;
    const table = U.table(['Campanha','Plataforma','Período',...(financial ? ['Investimento','Orçamento','CPL','CPC'] : []),'Leads','CTR','Conversões','Status',...(financial ? ['Ações'] : [])],items.map(row=>{
      const { cpl, cpc, ctr } = D.trafficMetrics(row);
      return [
        U.link('campaign-edit',row.name,row.id,D.clientOf(db,row)?.name || ''),esc(row.platform),`${prettyDate(row.startDate)} a ${prettyDate(row.endDate)}`,
        ...(financial ? [metricExists(row.investment) ? money(row.investment) : '—',metricExists(row.budget) ? money(row.budget) : '—',rate(cpl,money),rate(cpc,money)] : []),
        row.leads === '' || row.leads == null ? '—' : row.leads, rate(ctr,percent),row.conversions === '' || row.conversions == null ? '—' : row.conversions,U.badge(row.status),
        ...(financial ? [U.action('campaign-delete','Excluir campanha','trash',{id:row.id,iconOnly:true,className:'ghost'})] : [])
      ];
    }),U.empty('Nenhuma campanha no período.','','target'));
    return U.page('Tráfego Pago',`<div class="stack"><div class="between">${filterClient('traffic-client',client)}<span class="muted">Origem das métricas: cadastro manual</span></div>${summary}
      ${U.panel('Resultados por semana de fechamento',B.chart(aggregate,[{key:'leads',label:'Leads'},{key:'conversions',label:'Conversões'}],'Resultados de campanhas',String,String),'','chart-panel')}
      ${U.panel('Campanhas',table,'','table-panel')}</div>`,`${B.periodField('traffic-period')}${U.action('agents-traffic','Analisar métricas','sparkles',{className:'ghost'})}${U.action('campaign-new','Nova campanha','plus',{className:'primary'})}`);
  }

  function teamPage() {
    const people = D.active(db.team);
    const summary = people.map(person=>{
      const myProjects = D.active(db.projects).filter(row=>
        D.list(row.ownerIds).map(String).includes(String(person.id)) || D.active(row.deliverables).some(delivery=>D.active(delivery.tasks).some(task=>
          D.list(task.ownerIds).map(String).includes(String(person.id)) || D.active(task.subtasks).some(sub=>D.list(sub.ownerIds).map(String).includes(String(person.id))))));
      const tasks = D.active(db.services).filter(row=>D.getOwners(row).includes(String(person.id)));
      const open = tasks.filter(D.isOpen);
      const done = tasks.filter(row=>row.status === 'Concluído');
      const next = [...open.filter(row=>row.date && row.date >= D.nowDay()).map(row=>[row.date,row.title,'demand-open',row.id]),
        ...myProjects.filter(row=>row.endDate && row.endDate >= D.nowDay() && !D.isClosedProject(D.projectStatus(row,db.services))).map(row=>[row.endDate,row.name,'project-open',row.id])]
        .sort((a,b)=>a[0].localeCompare(b[0])).slice(0,3);
      return `<article class="panel stack"><div class="between"><div class="identity">${U.avatar(person.name,person.photoData,'large round')}<div><h3>${esc(person.name)}</h3><small>${esc(person.role || 'Equipe')}</small></div></div>${U.action('team-edit','Editar membro','edit',{id:person.id,iconOnly:true,className:'ghost'})}</div>
        ${person.skills ? `<p class="muted">${esc(person.skills)}</p>` : ''}
        <dl class="record-meta">${dataPill('Projetos',myProjects.length)}${dataPill('Demandas abertas',open.length)}${dataPill('Concluídas',done.length)}</dl>
        ${tasks.length ? U.progress(Math.round(100 * done.length / tasks.length),`Proporção de demandas concluídas de ${person.name}`) : ''}
        <div class="stack"><h4>Próximas entregas</h4>${next.length ? `<ul class="row-list">${next.map(([date,label,action,id])=>`<li>${U.link(action,label,id)}<time class="dim" datetime="${date}">${prettyDate(date)}</time></li>`).join('')}</ul>` : '<small>Sem entregas previstas.</small>'}</div>
      </article>`;
    });
    return U.page('Equipe',summary.length ? `<div class="card-grid">${summary.join('')}</div>` : U.panel('Membros',U.empty('Cadastre a equipe para atribuir responsabilidades.','','user',U.action('team-new','Adicionar pessoa','plus'))),
      `${BowStore.isAdmin() && !BowStore.local ? U.action('members-open','Acessos','settings') : ''}${U.action('team-new','Adicionar pessoa','plus',{className:'primary'})}`);
  }
  function teamEditor(id) {
    const person = D.find(db.team,id) || {};
    U.form({title:id ? 'Editar integrante' : 'Adicionar integrante',
      actions:id ? U.action('team-delete','Excluir integrante','trash',{id,className:'danger'}) : '',
      fields:U.input('Nome','name',{value:person.name,span:true})+U.input('Cargo','role',{value:person.role,optional:true})
        +U.input('Competências','skills',{value:person.skills,optional:true})+U.input('Foto','photo',{type:'file',accept:'image/png,image/jpeg,image/webp',optional:true,span:true}),
      save:async fields=>{
        const name = fields.name.trim();
        if (!name || D.active(db.team).some(item=>String(item.id) !== String(id) && D.norm(item.name) === D.norm(name))) throw new Error('Informe um nome único para a equipe.');
        const photo = fields.photo?.size ? (await processMediaFile(fields.photo,400)).data : '';
        if (photo && !safeImage(photo)) throw new Error('Selecione uma imagem compatível.');
        await A.save(data=>{
          const target = D.editable(data.team,id) || {id:D.uid()};
          Object.assign(target,{name,role:fields.role,skills:fields.skills,...(photo ? {photoData:photo} : {})});
          if (!id) data.team.push(target);
        });
      }});
  }

  A.register('social',socialPage);
  A.register('crm',crm);
  A.register('traffic',traffic);
  A.register('team',teamPage);
  A.handle('social-mode',(_,mode)=>{A.setPref('social-mode',mode);A.refresh();});
  A.handle('social-new',id=>editSocial(null,'',id));
  A.handle('social-open',showSocial);
  A.handle('social-edit',id=>editSocial(id));
  A.handle('social-on-date',(_,date)=>editSocial(null,date));
  A.handle('social-publish',recordPublication);
  A.handle('social-pdf',()=>{
    const clientId = calendarClient();
    const month = BowCalendar.read('social').slice(0,7);
    if (clientId) { openClientSchedulePdfModal(clientId,month,true); return; }
    U.form({title:'Exportar cronograma editorial',fields:U.input('Cliente','clientId',{choices:A.clientChoices({none:false}),span:true}),submit:'Abrir PDF',
      save:async fields=>{openClientSchedulePdfModal(fields.clientId,month,true);}});
  });
  A.handle('crm-mode',(_,mode)=>{A.setPref('crm-mode',mode);A.refresh();});
  A.handle('lead-new',()=>leadEditor());
  A.handle('lead-next-date',(_,date)=>leadEditor(null,date));
  A.handle('lead-edit',id=>leadEditor(id));
  A.handle('lead-open',showLead);
  A.handle('lead-convert',convertLead);
  A.handle('lead-delete',(id,_,button)=>A.remove('leads',id,button));
  A.handle('campaign-new',()=>campaignEditor());
  A.handle('campaign-edit',id=>campaignEditor(id));
  A.handle('campaign-delete',(id,_,button)=>A.remove('campaigns',id,button));
  A.handle('team-new',()=>teamEditor());
  A.handle('team-edit',teamEditor);
  A.handle('team-delete',(id,_,button)=>A.remove('team',id,button));
  const root = document.querySelector('#view');
  root.addEventListener('change',event=>{ const storage = event.target.dataset.operationFilter; if(storage){A.setPref(storage,event.target.value);A.refresh();}});
  root.addEventListener('input',event=>{if(event.target.id === 'crmSearch'){A.setPref('crm-search',event.target.value);A.refresh();}});
})();
