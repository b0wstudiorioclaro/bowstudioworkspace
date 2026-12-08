'use strict';

const BowCalendar = (() => {
  const A = BowApp, D = BowDomain, U = UI;
  const labels = { demand:'Demanda',project:'Projeto',meeting:'Reunião',publication:'Publicação',lead:'Follow-up',income:'A receber',expense:'A pagar' };
  const weekdays = ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
  const eventActions = { demand:'demand-open',project:'project-open',meeting:'meeting-edit',publication:'social-open',lead:'lead-open',income:'income-edit',expense:'expense-edit' };
  function chip(item, draggable = false) {
    return `<button type="button" class="agenda-chip event-${item.type}" data-act="agenda-open" data-id="${esc(item.id)}" data-value="${item.type}"
      title="${esc(`${labels[item.type]} · ${item.label}`)}" ${draggable && item.type === 'demand' ? `draggable="true" data-drag-demand="${esc(item.id)}"` : ''}><span>${esc(item.time || labels[item.type])}</span><strong>${esc(item.label)}</strong></button>`;
  }
  function dayItems(day,items) {
    const byHour = items.filter(item=>item.date === day);
    return byHour.length ? `<div class="calendar-daily">${byHour.map(item => `<article>${chip(item,true)}</article>`).join('')}</div>` : U.empty('Nenhum evento neste dia.','','calendar',U.action('calendar-create','Novo evento','plus',{value:day}));
  }
  function dates(view, current) {
    const date = D.dateOf(current);
    if (view === 'day') return [current];
    const monday = day => D.shift(day,-((D.dateOf(day).getDay() + 6) % 7));
    if (view === 'week') return Array.from({length:7},(_,index)=>D.shift(monday(current),index));
    const first = D.iso(new Date(date.getFullYear(),date.getMonth(),1));
    const next = D.iso(new Date(date.getFullYear(),date.getMonth()+1,1));
    const start = monday(first);
    const end = monday(D.shift(next,6));
    const list = [];
    for (let cursor=start; cursor<end; cursor=D.shift(cursor,1)) list.push(cursor);
    return list;
  }
  function calendar(view, current, items, scope) {
    if (view === 'day') return U.panel(prettyDate(current),dayItems(current,items),U.action('calendar-create','Novo evento','plus',{value:current}));
    const days = dates(view,current);
    const byDay = new Map();
    for (const item of items) { if (!byDay.has(item.date)) byDay.set(item.date,[]); byDay.get(item.date).push(item); }
    function renderDay(day) {
      const rows = byDay.get(day) || [];
      const month = D.asMonth(day) === D.asMonth(current);
      const data = `data-value="${esc(day)}"`;
      return `<div class="calendar-day ${day === D.nowDay() ? 'today' : ''} ${month ? '' : 'other-month'}" data-drop-date="${esc(day)}">
        <div class="between"><button type="button" class="text-button day-number" data-act="calendar-day" ${data} data-scope="${scope}" aria-label="${D.dateOf(day).toLocaleDateString('pt-BR', {day:'numeric',month:'long',year:'numeric'})}, ${rows.length} eventos">${Number(day.slice(-2))}</button>
          ${U.action('calendar-create',`Novo evento em ${prettyDate(day)}`,'plus',{value:day,iconOnly:true,className:'ghost cal-day-add'})}</div>
        <div class="desktop-events">${rows.slice(0,3).map(item=>chip(item,true)).join('')}
        ${rows.length > 3 ? `<button class="text-button" data-act="calendar-day" ${data} data-scope="${scope}">+ ${rows.length - 3} eventos</button>` : ''}</div>
        <div class="mobile-dots" aria-hidden="true">${[...new Set(rows.map(item=>item.type))].slice(0,3).map(type => `<span class="event-${type}"></span>`).join('')}</div></div>`;
    }
    return `<div class="calendar-grid calendar-compact" aria-label="${view === 'week' ? 'Semana' : 'Mês'}">${weekdays.map(day=>`<div class="calendar-weekday">${day}</div>`).join('')}${days.map(renderDay).join('')}</div>
    <div class="mobile-agenda stack"><h2 class="agenda-day-title">${prettyDate(current)}</h2>${dayItems(current,items)}</div>`;
  }
  const demandEvents = items => items.filter(item=>item.date).map(item=>({ type:'demand',date:item.date,time:item.time,id:item.id,label:item.title }));
  function nav(name, current, mode) {
    const month = D.dateOf(current).toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
    const span = dates(mode,current);
    const label = mode === 'day' ? prettyDate(current) : mode === 'week' ? `${prettyDate(span[0]).slice(0,5)} a ${prettyDate(span.at(-1))}` : month;
    return `<div class="toolbar calendar-nav">${U.action('calendar-shift','Anterior','left',{id:name,value:-1,iconOnly:true})}<strong>${esc(label)}</strong>${U.action('calendar-shift','Próximo','right',{id:name,value:1,iconOnly:true})}${U.action('calendar-today','Hoje',null,{id:name})}</div>`;
  }
  const read = scope => A.pref(`calendar-${scope}`,D.nowDay());
  const mode = () => A.pref('calendar-mode','month');
  const filtered = () => {
    const only = A.pref('calendar-type','');
    return D.agenda(db,BowStore.hasFinance()).filter(item=>!only || item.type === only);
  };
  function main() {
    const current = read('main'), view = mode();
    const selections = [['','Todos'],...Object.entries(labels).filter(([id])=>BowStore.hasFinance() || !['income','expense'].includes(id))];
    return U.page('Calendário',`<div class="stack">${U.tabs('calendar-mode',[['month','Mês','calendar'],['week','Semana','board'],['day','Dia','list']],view,'Período do calendário')}
      <div class="between">${nav('main',current,view)}<label class="field"><span class="sr-only">Categoria de evento</span><select id="calendarType">${U.options(selections,A.pref('calendar-type',''))}</select></label></div>
      <div class="chart-legend" aria-label="Legenda">${selections.slice(1).map(([id,label])=>`<span class="event-${id}"><i class="legend-dot swatch-event"></i>${esc(label)}</span>`).join('')}</div>
      ${calendar(view,current,filtered(),'main')}</div>`,U.action('calendar-create','Novo evento','plus',{value:current,className:'primary'}));
  }
  function meeting(id,date) {
    const item = D.find(db.events,id) || {};
    U.form({
      title:id ? 'Editar reunião' : 'Nova reunião',
      actions:id ? U.action('meeting-delete','Excluir reunião','trash',{id,className:'danger'}) : '',
      fields:U.input('Título','title',{value:item.title,span:true})+U.input('Cliente','clientId',{choices:A.clientChoices(),value:item.clientId,optional:true})
        + U.input('Data','date',{type:'date',value:item.date || date || D.nowDay()})+U.input('Horário','time',{type:'time',value:item.time,optional:true})
        + U.input('Link da reunião','url',{type:'url',value:item.url,optional:true,span:true})+U.input('Pauta','notes',{type:'textarea',value:item.notes,optional:true,span:true}),
      save:async props=>{
        const title = props.title.trim();
        const url = safeUrl(props.url);
        if (!title || (props.url && !url)) throw new Error('Informe um título e, quando houver, um link http ou https.');
        await A.save(data=>{
          const current = D.editable(data.events,id);
          const row = current || { id:D.uid() };
          Object.assign(row,props,{title,url});
          if (!current) data.events.push(row);
          A.log(data,`${current ? 'Atualizou' : 'Agendou'} ${title}`,'meeting-edit',row.id);
        });
      }
    });
  }
  A.register('calendar',main);
  A.handle('calendar-mode',(_,value)=>{A.setPref('calendar-mode',value);A.refresh();});
  A.handle('calendar-today',scope=>{A.setPref(`calendar-${scope}`,D.nowDay());A.refresh();});
  A.handle('calendar-shift',(scope,amount)=>{
    const shift = Number(amount), current=read(scope);
    if (scope === 'main' && mode() !== 'month') A.setPref('calendar-main',D.shift(current,mode() === 'day' ? shift : shift * 7));
    else { const date = D.dateOf(current); A.setPref(`calendar-${scope}`,D.iso(new Date(date.getFullYear(),date.getMonth()+shift,1))); }
    A.refresh();
  });
  A.handle('calendar-day',(_,date,target)=>{
    const scope = target.dataset.scope;
    if (scope === 'main') {
      A.setPref('calendar-main',date); A.setPref('calendar-mode','day'); A.refresh();
    } else if (scope === 'social') {
      A.setPref('calendar-social',date); A.refresh();
    } else {
      const items = demandEvents(BowDemands.visible());
      U.detail(prettyDate(date),dayItems(date,items),{drawer:false});
    }
  });
  A.handle('agenda-open',(id,type)=>{
    if (type === 'project') A.go('projects',id);
    else A.ref(eventActions[type])?.(id);
  });
  A.handle('calendar-create',(_,date)=>{
    const commands = [['meeting-new','Reunião','calendar'],['demand-edit-on-date','Demanda','tasks'],['social-on-date','Publicação','image'],['lead-next-date','Follow-up','funnel'],
      ...(BowStore.hasFinance() ? [['income-new','Conta a receber','downLeft'],['expense-new','Despesa','upRight']] : [])];
    U.detail(`Agendar em ${prettyDate(date)}`,`<div class="quick-grid">${commands.map(([id,label,icon])=>U.action(id,label,icon,{value:date})).join('')}</div>`,{drawer:false});
  });
  A.handle('meeting-edit',id=>meeting(id));
  A.handle('meeting-new',(_,date)=>meeting(null,date));
  A.handle('meeting-delete',(id,_,button)=>A.remove('events',id,button));
  document.querySelector('#view').addEventListener('change',event=>{if(event.target.id === 'calendarType'){A.setPref('calendar-type',event.target.value);A.refresh();}});
  function demandCalendar(items) {
    const current = read('demand');
    return `<div class="stack">${nav('demand',current,'month')}${calendar('month',current,demandEvents(items),'demand')}</div>`;
  }
  return { calendar, demandCalendar, nav, read };
})();
