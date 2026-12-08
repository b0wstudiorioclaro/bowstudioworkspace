'use strict';

// Styleguide interno (?styleguide=1): tokens e componentes nos temas claro e escuro, lado a lado.
(() => {
  const A = BowApp, D = BowDomain, U = UI;
  const swatches = ['bg', 'surface-1', 'surface-2', 'surface-3', 'state-hover', 'line', 'line-strong', 'outline', 'ink', 'muted', 'subtle', 'brand', 'accent', 'accent-soft', 'accent-border', 'green', 'amber', 'red', 'blue', 'purple', 'cyan', 'orange'];
  const statuses = [...D.STATUSES, 'Cancelado', 'Atrasado', 'Recebido', 'Rascunho', 'Aguardando resposta', 'Respondido', 'Analisado', 'Expirado'];

  function pane(theme) {
    const label = theme === 'light' ? 'Tema claro' : 'Tema escuro';
    const section = (title, html) => `<section class="stack"><h3>${title}</h3>${html}</section>`;
    return `<div class="styleguide-pane" data-theme="${theme}" aria-label="${label}"><h2>${label}</h2>
      ${section('Cores', `<div class="sg-swatches">${swatches.map(name => `<span class="sg-swatch" data-token="${name}"><i></i>--${name}</span>`).join('')}</div>`)}
      ${section('Tipografia', `<div class="sg-type"><p class="text-display">Mais Marca</p><h1>Título h1 · Visão geral</h1><h2>Título h2 · Demandas por status</h2><h3>Título h3 · Projetos em andamento</h3><h4>Título de cartão</h4>
        <p>Texto de corpo em Satoshi para descrições e parágrafos longos, com quebra equilibrada.</p><small>Legenda e metadados · 12 px</small>
        <p class="numeric">R$ 18.450,00 · 1.234 · 07/12/2026</p></div>`)}
      ${section('Espaçamento, raios e elevação', `<div class="sg-scale sg-space">${['1', '2', '3', '4', '6', '8', '10'].map(step => `<i data-s="${step}" title="--space-${step}"></i>`).join('')}</div>
        <div class="sg-scale sg-radius">${['xs', 'sm', 'control', 'panel', 'lg', 'pill'].map(radius => `<i data-r="${radius}" title="--radius-${radius}"></i>`).join('')}</div>
        <div class="sg-scale sg-shadow">${['1', '2', '3'].map(level => `<i data-e="${level}" title="--shadow-${level}"></i>`).join('')}</div>
        <div class="sg-motion" tabindex="0" role="img" aria-label="Exemplo de movimento: passe o cursor"><i></i></div><small>Movimento: 150, 200 e 250 ms com ease-out. Desligado com movimento reduzido.</small>`)}
      ${section('Botões', `<div class="sg-row">${U.action('sg-toast', 'Primário', 'plus', { className: 'primary' })}${U.action('sg-toast', 'Secundário', 'edit')}${U.action('sg-toast', 'Ghost', 'arrow', { className: 'ghost' })}${U.action('sg-toast', 'Excluir', 'trash', { className: 'danger' })}${U.action('sg-toast', 'Configurações', 'settings', { iconOnly: true })}</div>
        <div class="sg-row">${U.action('sg-toast', 'Desativado', '', { disabled: true })}${U.action('sg-toast', 'Salvando', '', { className: 'primary', loading: true })}<button type="button" class="text-button">Botão de texto</button></div>`)}
      ${section('Campos', `<div class="form-grid">${U.input('Cliente', `sg-${theme}-client`, { value: 'Clínica Norte' })}${U.input('Status', `sg-${theme}-status`, { choices: D.STATUSES, value: 'Em andamento' })}
        ${U.input('Briefing', `sg-${theme}-notes`, { type: 'textarea', value: 'Texto com várias linhas.', span: true, hint: 'Dica abaixo do campo.' })}
        <label class="check-field"><input type="checkbox" checked><span>Caixa de seleção</span></label>${U.switchField('Notificações por e-mail', `sg-${theme}-switch`, { checked: true, hint: 'Switch com descrição.' })}</div>`)}
      ${section('Status e chips', `<div class="sg-row">${statuses.map(status => U.badge(status)).join('')}</div><div class="sg-row">${['Landing page', 'Social media', 'Tráfego pago'].map(U.chip).join('')}</div>
        <div class="sg-row">${U.avatar('Joana Mendes', '')}${U.avatar('Carlos Silva', '', 'round')}${U.avatar('Lia Nunes', '', 'large round')}</div>`)}
      ${section('Navegação', `${U.tabs('sg-noop', [['a', 'Lista', 'list'], ['b', 'Kanban', 'board'], ['c', 'Calendário', 'calendar']], 'a', `Abas de exemplo, ${label.toLowerCase()}`)}
        <div class="sg-row">${U.segmented('sg-noop', [['w', 'Semana'], ['m', 'Mês'], ['q', 'Trimestre']], 'm', 'Período')}
        ${U.menu('Novo', 'plus', [['sg-toast', 'Demanda', 'tasks'], ['sg-toast', 'Projeto', 'folder'], ['sg-toast', 'Briefing', 'clipboard'], '-', ['sg-toast', 'Arquivar', 'archive', { danger: true }]], { className: 'primary', align: 'start' })}
        <button type="button" class="button icon-button" aria-label="Ajuda" data-tooltip="Tooltip no foco e no cursor">${U.icon('bell')}</button></div>`)}
      ${section('Indicadores e cartões', `<div class="stats three">${U.kpi({ label: 'Recebido no mês', value: money(18450), delta: .124, spark: [8, 9, 7, 11, 12, 14, 18] })}
        ${U.kpi({ label: 'Demandas atrasadas', value: '3', delta: -.25, inverse: true, spark: [6, 5, 5, 4, 4, 3] })}${U.kpi({ label: 'Aprovações', value: '5', delta: 0 })}</div>
        ${U.card('Cartão', '<p class="muted">Conteúdo do cartão com ações no rodapé.</p>', { footer: U.action('sg-toast', 'Ação', 'check', { className: 'primary' }) })}`)}
      ${section('Tabela', `<div class="panel table-panel">${U.table(['Demanda', 'Prazo', 'Status', 'Valor'], [['Revisar wireframes', '09/12/2026', U.badge('Em andamento'), money(1200)], ['Aprovar pauta', '10/12/2026', U.badge('Aguardando aprovação'), money(850)]], '', `Exemplo, ${label.toLowerCase()}`)}</div>
        <div data-density="compact" class="panel table-panel">${U.table(['Densidade compacta', 'Prazo', 'Status'], [['Publicar carrossel', '11/12/2026', U.badge('Agendado')], ['Ajustar cartela', '06/12/2026', U.badge('Atrasado')]], '', `Compacta, ${label.toLowerCase()}`)}</div>`)}
      ${section('Feedback', `${U.banner('red', 'Não foi possível sincronizar', 'Confira sua conexão. As alterações ficam salvas e serão enviadas ao reconectar.', U.action('sg-toast', 'Tentar de novo', 'refresh'))}
        ${U.banner('amber', 'Você está offline', 'As alterações serão sincronizadas quando a conexão voltar.')}${U.banner('green', 'Tudo sincronizado')}
        ${U.loading('Carregando exemplo')}
        <div class="panel">${U.empty('Nenhuma demanda nesta lista.', 'Crie a primeira demanda ou ajuste os filtros.', 'tasks', U.action('sg-toast', 'Nova demanda', 'plus', { className: 'primary' }))}</div>
        <div class="sg-row">${U.action('sg-toast-undo', 'Toast com Desfazer', 'refresh')}${U.action('sg-dialog', 'Abrir diálogo', 'layers')}${U.action('sg-drawer', 'Abrir drawer', 'sidebar')}</div>`)}
    </div>`;
  }

  A.register('styleguide', () => U.page('Styleguide', `<div class="styleguide">
      <div class="panel between"><p class="muted">Tokens e componentes de <code>app/theme.css</code> e <code>app/components.js</code>. O tema do workspace segue a preferência em Configurações.</p>
        ${U.segmented('appearance', [['theme:system', 'Sistema'], ['theme:light', 'Claro'], ['theme:dark', 'Escuro']], `theme:${A.themePref()}`, 'Tema do workspace')}</div>
      <div class="styleguide-themes">${pane('light')}${pane('dark')}</div></div>`,
    U.action('navigate', 'Configurações', 'settings', { value: 'settings', className: 'ghost' }), 'Página interna de validação do design system.'));
  A.handle('sg-toast', () => A.toast('Ação de exemplo executada.'));
  A.handle('sg-toast-undo', () => A.toast('Demanda arquivada.', { undo: () => A.toast('Arquivamento desfeito.') }));
  A.handle('sg-dialog', () => U.detail('Diálogo', '<p>Diálogos ficam no nível 3 de superfície, com fundo escurecido e foco preso.</p>', { drawer: false }));
  A.handle('sg-drawer', () => U.detail('Drawer', '<p>O drawer entra pela lateral e ocupa a tela inteira no celular.</p>'));
})();
