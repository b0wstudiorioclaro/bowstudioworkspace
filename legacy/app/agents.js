'use strict';

(() => {
  const A = BowApp, D = BowDomain, U = UI, S = BowStore;
  const agents = [['demands','Assistente de Demandas'],['briefing','Análise de Briefing'],['social','Social Media'],['summary','Resumo do Cliente ou Projeto'],['finance','Financeiro'],['traffic','Tráfego Pago']];
  const metricInputs = [['investment','Investimento em mídia (R$)'],['leads','Leads'],['clicks','Cliques'],['impressions','Impressões'],['conversions','Conversões']];
  const instructions = {
    briefing: 'Gere um briefing para esta demanda.',
    checklist: 'Sugira um checklist para esta demanda.',
    caption: 'Escreva uma legenda para esta demanda.'
  };
  const panel = () => document.querySelector('#recordDialog[open] [data-agents-panel]');
  const dialog = () => document.querySelector('#recordDialog');
  let session = null;
  const initial = () => ({ agent:'demands', context:{}, text:'', turns:[], sending:false, available:false, error:'' });
  const sameContext = (a,b) => ['clientId','projectId','demandId','campaignId','briefingId'].every(key => String(a[key] || '') === String(b[key] || '')) &&
    JSON.stringify(a.metrics || {}) === JSON.stringify(b.metrics || {});

  function contextFields(agent, context) {
    if (agent === 'briefing') {
      const answered = D.active(db.briefings).filter(item => item.respondedAt || BowBriefings.responseOf(item)?.submittedAt);
      return answered.length ? U.input('Briefing respondido','briefingId',{choices:answered.map(item=>[item.id,!item.client || item.title.includes(item.client) ? item.title : `${item.title} · ${item.client}`]),value:context.briefingId,span:true})
        : '<p class="muted">Nenhum briefing respondido ainda. Envie um briefing em Briefings e volte quando o cliente responder.</p>';
    }
    if (agent === 'finance') return '<p class="muted">O agente usa os totais do caixa e das contas, sem anexos ou dados fiscais.</p>';
    if (agent === 'traffic') {
      const campaigns = [['','Sem campanha'],...D.active(db.campaigns).map(item=>[item.id,item.name])];
      return `<div class="form-grid">${U.input('Campanha','campaignId',{choices:campaigns,value:context.campaignId,span:true,optional:true})}
        ${metricInputs.map(([name,label])=>U.input(label,name,{type:'number',min:0,max:10000000000,step:name === 'investment' ? '.01' : 1,value:context.metrics?.[name],optional:true})).join('')}</div>`;
    }
    const demand = D.find(db.services,context.demandId);
    if (demand) return `<p class="muted">Demanda · ${esc(demand.title)}</p>`;
    return `<div class="form-grid">
      ${U.input('Cliente','clientId',{choices:A.clientChoices(),value:context.clientId,optional:true})}
      ${U.input('Projeto','projectId',{choices:A.projectChoices(context.clientId),value:context.projectId,optional:true})}</div>`;
  }

  function readContext(values, current) {
    if (values.agent === 'finance') return {};
    if (values.agent === 'briefing') return { briefingId:values.briefingId || '' };
    if (values.agent === 'traffic') {
      const metrics = Object.fromEntries(metricInputs.map(([name])=>[name,values[name]]).filter(([,value])=>value !== '' && value != null));
      return { campaignId:values.campaignId || '',metrics };
    }
    if (!['summary','traffic'].includes(values.agent) && current.demandId) return { demandId:current.demandId };
    return { clientId:values.clientId || '',projectId:values.projectId || '' };
  }

  function updatePanel(focus = '') {
    const state = session;
    if (!state) return;
    const { agent, context, text, turns, sending, available, error } = state;
    const turnList = turns.map(turn => {
      const proposal = turn.drafts?.length ? `<div class="panel stack">
        <h3>Prévia das demandas</h3>
        <ol class="stack agents-drafts">${turn.drafts.map(draft => `<li>
          <strong>${esc(draft.title)}</strong><small>${esc(draft.priority)} · ${draft.date ? prettyDate(draft.date) : 'Sem prazo'}${draft.time ? ` · ${esc(draft.time)}` : ''}</small>
          ${draft.notes ? `<p class="multiline">${esc(draft.notes)}</p>` : ''}
          ${D.list(draft.checklist).length ? `<ul>${D.list(draft.checklist).map(item => `<li>${esc(item)}</li>`).join('')}</ul>` : ''}
        </li>`).join('')}</ol>
        ${turn.saved ? '<p role="status">Demandas criadas.</p>' : U.action('agents-apply','Criar demandas','check',{id:turn.id,className:'primary',disabled:turn.saving})}
      </div>` : '';
      return `<article class="agent-turn stack"><div class="agent-question"><strong>Você</strong><p class="multiline">${esc(turn.question)}</p></div>
        <div class="agent-answer stack"><strong>${esc(turn.label)}</strong><p class="multiline">${esc(turn.answer)}</p>${proposal}</div></article>`;
    }).join('');
    const availableAgents = agents.filter(([name])=>name !== 'finance' || S.hasFinance());
    U.detail('Agentes',`<div class="stack" data-agents-panel>
      ${available ? `<div class="agents-chat stack" role="log" aria-label="Histórico da sessão">${turnList || '<p class="muted">Descreva o que você precisa preparar.</p>'}</div>
      <form class="stack" data-agent-form>
        ${U.input('Agente','agent',{choices:availableAgents,value:agent})}${contextFields(agent,context)}
        ${U.input('Mensagem','text',{type:'textarea',value:text,hint:'Compartilhe só o contexto necessário. Dados fiscais e anexos ficam no workspace.'})}
        <div class="toolbar"><button class="button primary" type="submit" ${sending ? 'disabled' : ''}>${sending ? 'Gerando rascunho…' : 'Enviar mensagem'}</button></div>
        ${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}
      </form>` : U.empty('Agentes indisponíveis',S.local ? 'Os agentes de IA funcionam no workspace conectado à nuvem.' : 'O backend de IA ainda não foi implantado. Um administrador precisa publicar a função dos agentes e preencher agentsEndpoint em firebase-config.json.','sparkles')}
    </div>`);
    const form = panel()?.querySelector('form');
    if (!form) return;
    form.elements.text.maxLength = 2400;
    if (focus) form.elements[focus]?.focus({preventScroll:true});
    const chat = panel().querySelector('.agents-chat');
    chat.scrollTop = chat.scrollHeight;
  }

  async function open(context, agent, text) {
    const state = session ||= initial();
    if (context) state.context = context;
    if (agent) state.agent = agent;
    if (text) state.text = text;
    state.available = await S.agentsAvailable().catch(() => false);
    if (session === state) updatePanel('text');
  }

  async function send(form) {
    const state = session;
    if (!state || state.sending) return;
    const values = Object.fromEntries(new FormData(form));
    const context = state.context = readContext(values,state.context);
    const agent = state.agent = values.agent;
    const question = state.text = values.text.trim();
    if (!question) return;
    state.sending = true;
    state.error = '';
    const history = state.turns.filter(turn => turn.agent === agent && sameContext(turn.context,context)).slice(-4)
      .map(({question,answer}) => ({question,answer}));
    updatePanel();
    try {
      const result = await S.askAgent({agent,text:question,context,history});
      if (session !== state || agent === 'finance' && !S.hasFinance()) return;
      state.turns.push({
        id:D.uid(), agent, label:agents.find(([value])=>value === agent)?.[1] || 'Agente', context, question, answer:result.message,
        clientId:result.clientId || '', projectId:result.projectId || '', briefingId:result.briefingId || '', drafts:D.list(result.drafts).slice(0,5)
      });
      state.text = '';
    } catch (error) { state.error = error.message; }
    finally {
      state.sending = false;
      if (session === state && panel()) updatePanel('text');
    }
  }

  A.handle('agents-open',() => open(session?.context.demandId ? {} : undefined));
  A.handle('agents-demand',(id,action) => open({demandId:id},action === 'caption' ? 'social' : 'demands',instructions[action]));
  A.handle('agents-summary',(id,type) => open(type === 'client' ? {clientId:id} : {projectId:id},'summary','Resuma a situação e os próximos prazos para a reunião.'));
  A.handle('agents-briefing',id => open({briefingId:id},'briefing','Analise este briefing, aponte as lacunas e proponha as primeiras demandas.'));
  A.handle('agents-traffic',() => open({},'traffic','Sugira otimizações com as métricas informadas.'));
  A.handle('agents-apply',async id => {
    const turn = session?.turns.find(item=>item.id === id);
    if (!turn?.drafts?.length || turn.saved || turn.saving || document.querySelector('#confirmDialog').open) return;
    if (!await U.confirm('Criar demandas?', `Serão criadas ${turn.drafts.length} demandas com os dados exibidos na prévia.`, 'Confirmar criação')) return;
    turn.saving = true;
    updatePanel();
    try {
      await A.save(data => {
        A.validateProject(turn.projectId,turn.clientId);
        const client = D.editable(data.clients,turn.clientId);
        for (const draft of turn.drafts) {
          const item = {
            id:D.rowId(),title:draft.title,notes:draft.notes,date:draft.date,time:draft.time,priority:draft.priority,
            clientId:client?.id || '',client:client?.name || '',projectId:turn.projectId,category:'Interna',...(turn.briefingId ? { briefingId:turn.briefingId } : {}),
            status:'Pendente',createdAt:new Date().toISOString(),
            checklist:D.list(draft.checklist).map(title=>({id:D.uid(),title,done:false}))
          };
          BowDemands.history(item,`Criou a demanda com o agente ${turn.label}`);
          data.services.push(item);
          A.log(data,`Criou ${item.title} com o agente ${turn.label}`,'demand-open',item.id);
        }
      },{ message:'Demandas criadas.' });
      turn.saved = true;
    } finally {
      turn.saving = false;
      if (panel()) updatePanel('text');
    }
  });
  dialog().addEventListener('submit', event => {
    if (!event.target.matches('[data-agent-form]')) return;
    event.preventDefault();
    send(event.target);
  });
  dialog().addEventListener('change', event => {
    const form = event.target.closest('[data-agent-form]');
    if (!form || !session) return;
    if (form.elements.clientId === event.target) form.elements.projectId.innerHTML = U.options(A.projectChoices(event.target.value),'');
    if (form.elements.agent === event.target) {
      const agent = event.target.value;
      session.agent = agent;
      if (['traffic','finance','summary','briefing'].includes(agent)) delete session.context.demandId;
      if (['traffic','finance','briefing'].includes(agent)) session.context = agent === 'briefing' ? { briefingId:session.context.briefingId || '' } : {};
      updatePanel('agent');
    } else session.context = readContext(Object.fromEntries(new FormData(form)),session.context);
  });
  dialog().addEventListener('input', event => {
    if (session && !session.sending && event.target.matches('[data-agent-form] textarea')) session.text = event.target.value;
  });
  window.addEventListener('bow:logout', () => { session = null; });
  window.addEventListener('bow:permissions', () => {
    if (!session || S.hasFinance()) return;
    session.turns = session.turns.filter(turn=>turn.agent !== 'finance');
    if (session.agent === 'finance') Object.assign(session,{ agent:'demands',context:{},text:'',error:'' });
    if (panel()) updatePanel();
  });
})();
