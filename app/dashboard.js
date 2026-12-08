'use strict';

const BowDashboard = (() => {
  const A = BowApp, D = BowDomain, U = UI;
  const compactMoney = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
  const months = new Intl.DateTimeFormat('pt-BR', { month: 'short' });
  const colors = ['#a7a7b4', '#6e9bff', '#ae96f9', '#e7b568', '#6bc6d1', '#6dcb99', '#f5a674', '#8a8a9c'];

  function monthRange(month) {
    const start = `${month}-01`;
    const date = D.dateOf(start);
    const fromPrior = D.iso(new Date(date.getFullYear(), date.getMonth() - 1, 1));
    const priorEnd = D.shift(start, -1);
    return { start, end: D.iso(new Date(date.getFullYear(), date.getMonth() + 1, 0)), fromPrior, priorEnd };
  }
  function period(name, fallback = D.asMonth(D.nowDay())) { return A.pref(name, fallback); }
  function periodField(name, month = period(name)) { return `<label class="field month-filter"><span class="sr-only">Período</span><input type="month" data-period="${name}" data-focus="${name}" value="${esc(month)}" aria-label="Período"></label>`; }

  function financialPeriod(name) {
    const today = D.asMonth(D.nowDay());
    const months = D.financially(db).movements.filter(row => Number(row.value)).map(row => D.asMonth(row.date)).filter(Boolean);
    const fallback = months.includes(today) ? today : months[0] || today;
    return period(name, fallback);
  }

  function metric(label, value, detail, icon, action, options = {}) {
    const inside = `<span class="metric-head"><span>${esc(label)}</span><span class="metric-icon">${U.icon(icon, 17)}</span></span><strong>${esc(value)}</strong><small>${esc(detail)}</small>`;
    return action ? `<button type="button" class="metric ${options.hero ? 'hero' : ''}" data-act="${action}" data-value="${esc(options.value || '')}">${inside}</button>` : `<div class="metric ${options.hero ? 'hero' : ''}">${inside}</div>`;
  }

  function smoothLine(points) {
    // A inclinação é nula nas inversões e nos trechos planos para não criar picos entre valores reais.
    const slopes = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
    const tangents = points.map((_, i) => {
      if (i === 0) return slopes[0];
      if (i === points.length - 1) return slopes[i - 1];
      const before = slopes[i - 1], after = slopes[i];
      return before * after > 0 ? 2 * before * after / (before + after) : 0;
    });
    return points.reduce((path, [x, y], i) => {
      if (i === 0) return `M${x} ${y}`;
      const [previousX, previousY] = points[i - 1];
      const dx = (x - previousX) / 3;
      return `${path} C${previousX + dx} ${previousY + tangents[i - 1] * dx} ${x - dx} ${y - tangents[i] * dx} ${x} ${y}`;
    }, '');
  }

  function chart(rows, series, title, formatter = money, tickFormat = value => 'R$ ' + compactMoney.format(value)) {
    if (!rows.length || !rows.some(row => series.some(item => Number(row[item.key])))) return U.empty('Sem movimentações no período.', '', 'chart');
    const palette = ['var(--brand)', 'var(--chart-secondary)', 'var(--green)'];
    const max = Math.max(1, ...rows.flatMap(row => series.map(item => row[item.key] || 0)));
    const pow = 10 ** Math.floor(Math.log10(max));
    const ceil = Math.ceil(max / pow) * pow;
    const marks = [ceil, ceil * .75, ceil * .5, ceil * .25, 0];
    const grid = marks.map((_, index) => `<path d="M0 ${4 + index * 38}h480" class="chart-gridline" vector-effect="non-scaling-stroke"/>`).join('');
    const plots = series.map((item, index) => {
      const positions = rows.map((row, i) => [rows.length === 1 ? 240 : i * 480 / (rows.length - 1), 156 - (row[item.key] || 0) / ceil * 152]);
      const path = smoothLine(positions);
      const shade = index === 0 && positions.length > 1 ? `<path d="${path} L480 156 H0 Z" fill="url(#chartFade)"/>` : '';
      const point = positions.length === 1 ? `<circle cx="${positions[0][0]}" cy="${positions[0][1]}" r="3" fill="${palette[index]}"/>` : '';
      return `${shade}<path class="chart-line" d="${path}" fill="none" stroke="${palette[index]}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linecap="round"/>${point}`;
    }).join('');
    return `<div class="chart-legend">${series.map((item, index) => `<span><i class="legend-dot" style="--swatch:${palette[index]}"></i>${esc(item.label)}</span>`).join('')}</div>
      <div class="chart-frame" aria-hidden="true"><div class="chart-y">${marks.map(value => `<span>${esc(tickFormat(value))}</span>`).join('')}</div><div class="chart-plot">
        <svg viewBox="-4 -3 488 166" preserveAspectRatio="none"><defs><linearGradient id="chartFade" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="156"><stop offset="0%" stop-color="var(--brand)" stop-opacity=".16"/><stop offset="100%" stop-color="var(--brand)" stop-opacity="0"/></linearGradient></defs>${grid}${plots}</svg></div>
        <div class="chart-x">${rows.map(row => `<span>${esc(row.label)}</span>`).join('')}</div></div>
      <details class="chart-details"><summary>Ver dados do gráfico</summary>${U.table(['Período', ...series.map(item => item.label)], rows.map(row => [esc(row.label), ...series.map(item => esc(formatter(row[item.key] || 0)))]), '', title)}</details>`;
  }

  function monthSeries(finance, start, end) {
    const result = [];
    for (let cursor = start; cursor <= end; cursor = D.shift(cursor, 7)) {
      const last = [end, D.shift(cursor, 6)].sort()[0];
      const selected = finance.movements.filter(row => row.date >= cursor && row.date <= last);
      result.push({ label: `${Number(cursor.slice(-2))}–${Number(last.slice(-2))}`, inflow: D.sum(selected.filter(row => row.direction === 'in')), outflow: D.sum(selected.filter(row => row.direction === 'out')) });
    }
    return result;
  }
  function demandChart(items) {
    const counts = [...D.STATUSES, 'Cancelado'].map((status, index) => [status, items.filter(row => D.status(row) === status).length, colors[index]]);
    if (!items.length) return U.empty('Nenhuma demanda no período.', '', 'tasks');
    return `<div class="status-chart">
      ${counts.map(([status, count, color]) => `<div class="status-line"><button class="text-button" type="button" data-act="demand-filter" data-value="status:${esc(status)}">${esc(status)}</button><progress style="--tone-fg:${color}" value="${count}" max="${items.length}" aria-label="${esc(status)}, ${count} demandas"></progress><strong>${count}</strong></div>`).join('')}
    </div>`;
  }
  function itemList(items, renderer, fallback) {
    return items.length ? `<ul class="row-list">${items.map(renderer).join('')}</ul>` : U.empty(fallback, '', 'circle');
  }
  function demandList(items, title) {
    return itemList(items, row => `<li><div class="row-copy">${U.link('demand-open', row.title, row.id, D.clientOf(db, row)?.name || row.client || 'Interna')}</div><time class="dim" datetime="${esc(row.date || '')}">${prettyDate(row.date)}</time></li>`, title);
  }
  function projectList(items) {
    return itemList(items, project => {
      const progress = D.projectProgress(project, db.services);
      return `<li><div class="identity">${U.avatar(D.clientOf(db, project)?.name || project.name, D.clientOf(db, project)?.logoData)}<div>${U.link('project-open', project.name, project.id, D.clientOf(db, project)?.name || project.category || 'Projeto interno')}</div></div><div class="overview-progress">${U.progress(progress.percent, `Progresso de ${project.name}`)}</div></li>`;
    }, 'Nenhum projeto ativo.');
  }
  function eventList(items) {
    return itemList(items, row => `<li><div class="row-copy">${U.link('agenda-open', row.label, row.id, row.time || '')}</div><time class="dim" datetime="${esc(row.date)}">${prettyDate(row.date)}</time></li>`.replace('data-act="agenda-open"', `data-act="agenda-open" data-value="${row.type}"`), 'Sem eventos nos próximos dias.');
  }
  function activityList(items) {
    return itemList(items, item => `<li class="activity-list"><div class="row-copy">${item.target ? U.link('activity-open', item.text, item.targetId, item.actor).replace('data-act="activity-open"', `data-act="activity-open" data-value="${esc(item.target)}"`) : `<strong>${esc(item.text)}</strong><small>${esc(item.actor)}</small>`}</div><time class="dim" datetime="${esc(item.time)}" title="${esc(new Date(item.time).toLocaleString('pt-BR'))}">${prettyDate(item.time?.slice(0, 10))}</time></li>`, 'Nenhuma atividade registrada.');
  }

  function recovery() {
    if (!BowStore.isAdmin() || BowStore.hasRecords(db)) return '';
    const detail = BowStore.local
      ? 'Se você já usava o Gestão, exporte o backup JSON nas configurações da versão publicada e importe o arquivo aqui.'
      : 'Importe um backup JSON ou migre os registros da versão anterior do Firebase.';
    const actions = BowStore.local
      ? '<a class="button" href="https://b0wstudiorioclaro.github.io/bowstudiogestao/" target="_blank" rel="noopener noreferrer">Abrir versão publicada</a>'
      : U.action('migrate-cloud', 'Migrar da nuvem anterior', 'refresh');
    return U.panel('Recupere seus dados', `<div class="stack"><p class="muted">${detail}</p>
      <div class="toolbar">${U.action('backup-import', 'Importar backup JSON', 'upload', { className: 'primary' })}${actions}</div></div>`, '', 'recovery-panel');
  }

  function render() {
    const useFinance = BowStore.hasFinance();
    const month = useFinance ? financialPeriod('overview-period') : period('overview-period');
    const { start, end, priorEnd, fromPrior } = monthRange(month);
    const financial = useFinance && D.financially(db, start, end);
    const all = D.active(db.services);
    const tasks = all.filter(row => row.date >= start && row.date <= end);
    const projects = D.active(db.projects).filter(project => !D.isClosedProject(D.projectStatus(project, all)));
    const open = all.filter(D.isOpen);
    const late = open.filter(row => D.overdue(row));
    const approvals = open.filter(row => row.status === 'Aguardando aprovação');
    const upcoming = open.filter(row => row.date >= D.nowDay() && !D.overdue(row)).sort((a,b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
    const agenda = D.agenda(db, useFinance).filter(event => event.date >= D.nowDay() && event.date <= D.shift(D.nowDay(), 7));
    const history = D.active(db.activity).slice().sort((a,b) => b.time.localeCompare(a.time)).slice(0, 5);
    const upcomingFinance = useFinance && [...financial.pendingIncome.map(row => [row, 'income-edit']), ...financial.pendingExpense.map(row => [row, 'expense-edit'])]
      .filter(([row]) => row.due && row.due <= D.shift(D.nowDay(), 7)).sort(([a],[b]) => a.due.localeCompare(b.due)).slice(0, 5);
    const priorMotion = useFinance && financial.movements.some(row => row.date >= fromPrior && row.date <= priorEnd);
    const priorReceivables = useFinance && D.active(db.incomes).filter(row => row.due >= fromPrior && row.due <= priorEnd);
    const monthReceivables = useFinance && financial.pendingIncome.filter(row => row.due >= start && row.due <= end);
    const projectContent = U.panel('Projetos em andamento', projectList(projects.slice(0, 5)),
      U.action('navigate', 'Ver projetos', 'arrow', { value: 'projects', iconOnly: true, className: 'ghost' }), 'overview-projects compact-empty');
    const monthLabel = D.dateOf(start).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    const performance = useFinance ? U.panel('Desempenho financeiro',
      `<div class="overview-chart-summary"><div class="chart-total">${money(financial.monthlyIncome)}</div><p class="muted chart-helper">Receitas confirmadas em ${esc(monthLabel)}</p></div>
      ${chart(monthSeries(financial, start, end), [{key:'inflow',label:'Entradas'},{key:'outflow',label:'Saídas'}], 'Fluxo financeiro')}`,
      `<div class="toolbar">${periodField('overview-period',month)}${U.action('navigate','Ver financeiro','arrow',{ value:'finance',className:'ghost' })}</div>`, 'chart-panel overview-performance') : '';
    const stats = `<section class="overview-indicators" aria-label="Indicadores do workspace">
      ${useFinance ? metric('Saldo em caixa', money(financial.balance), priorMotion ? `${money(financial.balanceAt(end) - financial.balanceAt(priorEnd))} no período` : 'Movimentos confirmados', 'wallet', 'navigate', { value: 'cash', hero: true }) : ''}
      ${metric('Projetos ativos', projects.length, `${projects.filter(item => D.projectStatus(item, all) === 'Em andamento').length} em andamento`, 'folder', 'navigate', { value: 'projects', hero: !useFinance })}
      ${metric('Demandas abertas', open.length, late.length ? `${late.length} ${late.length === 1 ? 'atrasada' : 'atrasadas'}` : 'Sem atrasos', 'tasks', 'demand-filter', { value: 'open' })}
      ${useFinance ? metric('Contas a receber', money(financial.receivable), priorReceivables.length && monthReceivables.length ? `${money(D.sum(monthReceivables))} no período` : `${financial.pendingIncome.length} ${financial.pendingIncome.length === 1 ? 'pendência' : 'pendências'}`, 'downLeft', 'navigate', { value: 'receivables' })
        : metric('Aprovações pendentes', approvals.length, 'Demandas em revisão', 'hourglass', 'demand-filter', { value: 'status:Aguardando aprovação' })}
    </section>`;
    return `<div class="overview stack">${recovery()}
      <div class="overview-highlights">${stats}
        ${U.panel('Demandas por status', demandChart(tasks), U.action('navigate','Abrir demandas','arrow',{ value:'services', iconOnly:true, className:'ghost' }), 'overview-status')}
        ${projectContent}</div>
      ${performance}
      <div class="two-col">
        ${U.panel('Próximas entregas', demandList(upcoming.slice(0, 5), 'Sem entregas programadas.'), '', 'compact-empty')}
        ${U.panel('Demandas atrasadas', demandList(late.slice(0,5), 'Nenhuma demanda atrasada.'), U.action('demand-filter', 'Ver atrasadas', 'arrow', { value:'late', className:'ghost' }), 'compact-empty')}
        ${U.panel('Agenda dos próximos dias', eventList(agenda.slice(0, 5)), U.action('navigate', 'Abrir calendário', 'arrow', { value:'calendar', className:'ghost' }), 'compact-empty')}
        ${U.panel('Atividade recente', activityList(history), '', 'compact-empty')}
        ${U.panel('Aguardando aprovação', demandList(approvals.slice(0,5), 'Nenhuma demanda aguardando aprovação.'), '', 'compact-empty')}
        ${useFinance ? U.panel('Vencimentos financeiros', itemList(upcomingFinance, ([row, action]) => `<li><div class="row-copy">${U.link(action, row.description, row.id, prettyDate(row.due))}</div><strong>${money(row.value)}</strong></li>`, 'Nenhum pagamento próximo do vencimento.'), '', 'compact-empty') : ''}
      </div></div>`;
  }

  document.querySelector('#appShell').addEventListener('change', event => {
    const name = event.target.dataset.period;
    if (name && /^\d{4}-\d{2}$/.test(event.target.value)) { A.setPref(name, event.target.value); A.refresh(); }
  });
  A.register('dashboard', render);
  A.handle('activity-open', (id, name) => A.ref(name)?.(id));

  return { chart, metric, periodField, period, financialPeriod, monthRange, monthSeries, activityList, projectList, demandList, months };
})();
