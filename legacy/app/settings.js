'use strict';

(() => {
  const A = BowApp, D = BowDomain, U = UI, S = BowStore;
  const collectionLabels = { clients:'Clientes',services:'Demandas',projects:'Projetos',events:'Reuniões',leads:'Oportunidades',campaigns:'Campanhas',team:'Equipe',templates:'Modelos',incomes:'Contas a receber',expenses:'Despesas',cashEntries:'Caixa',partners:'Sócios' };
  const labelOf = item => item.title || item.name || item.description || item.company || 'Registro';
  const previousCollections = () => Object.keys(collectionLabels).filter(collection=>S.hasFinance() || !D.FINANCE.includes(collection));
  const previousRecords = () => previousCollections().flatMap(key => D.list(db[key]).filter(item=>item.archivedAt).map(item=>[key,item]));
  const legalLinks = `<nav class="legal-links" aria-label="Privacidade e termos">
    <a href="./privacidade.html">Política de Privacidade</a><a href="./termos.html">Termos de Uso</a>
    <a href="./cookies.html">Política de Cookies</a><button class="text-button" type="button" data-cookie-preferences>Preferências de cookies</button></nav>`;
  const jsonDownload = (name, data) => U.download(name, JSON.stringify(data, null, 2), 'application/json;charset=utf-8');
  function render() {
    const user = S.profile;
    const favorites = A.pref('favorites',[]);
    const picked = D.active(db.projects).filter(project=>favorites.includes(String(project.id)));
    const previous = previousRecords().length;
    const favoritesPanel = U.panel('Projetos favoritos',BowDashboard.projectList(picked));
    const previousPanel = previous ? U.panel('Registros anteriores',`<div class="between"><strong>${previous} ${previous === 1 ? 'registro' : 'registros'}</strong>${U.action('previous-open','Gerenciar','list')}</div>`) : '';
    const canImport = S.isAdmin();
    const tools = `<div class="toolbar">${S.hasFinance() ? U.action('backup-export','Exportar backup','download') : ''}
      ${canImport ? U.action('backup-import','Importar backup','upload') : ''}${canImport && !S.local ? U.action('migrate-cloud','Migrar da nuvem anterior','refresh') : ''}
      ${canImport ? U.action('migrate-device','Recuperar cache anterior','archive') : ''}</div>`;
    return U.page('Configurações',`<div class="stack">
      ${U.panel('Workspace',`<div class="stack"><div class="identity">${U.avatar(A.actor(),null,'large round')}<div><strong>${esc(A.actor())}</strong><small>${esc(S.local ? 'Dados neste navegador' : S.ROLES[user.role])}</small></div></div><div class="toolbar">${!S.local ? U.action('sync-now','Sincronizar agora','refresh') : ''}${S.isAdmin() && !S.local ? U.action('members-open','Gerenciar acessos','user') : ''}${!S.local ? U.action('logout','Sair','logout') : ''}</div></div>`)}
      ${U.panel('Aparência',`<div class="appearance-grid">
        <div class="field"><span id="themeLabel">Tema</span>${U.segmented('appearance',[['theme:system','Sistema','sidebar'],['theme:light','Claro','sun'],['theme:dark','Escuro','moon']],`theme:${A.themePref()}`,'Tema')}</div>
        <div class="field"><span>Densidade das listas</span>${U.segmented('appearance',[['density:comfortable','Confortável'],['density:compact','Compacta']],`density:${A.pref('density','comfortable')}`,'Densidade das listas')}</div>
        <label class="field"><span>Fonte dos títulos</span><select id="headingFont">${U.options([['clash','Clash Display'],['satoshi','Satoshi']], A.pref('heading-font','clash'))}</select></label>
        ${S.isAdmin() ? `<div class="field"><span>Design system</span><a class="button" href="?${S.local ? 'local=1&amp;' : ''}styleguide=1">${U.icon('layers',17)}<span>Abrir styleguide</span></a></div>` : ''}</div>`)}
      ${U.panel('Meus dados',`<div class="stack"><div class="toolbar">${U.action('privacy-own','Acessar meus dados','user')}${S.isAdmin() && !S.local ? U.action('privacy-queue','Solicitações de privacidade','list') : ''}</div>${legalLinks}</div>`)}
      ${S.isAdmin() ? U.panel('Identidade do estúdio',`<div class="between"><p class="muted">Símbolo e assinatura usados na navegação e nos documentos.</p>${U.action('branding-edit','Editar identidade','edit')}</div>`) : ''}
      ${canImport || S.hasFinance() ? U.panel('Backup e migração',`<div class="stack"><p class="muted">Restaure um backup em um workspace vazio. Seus registros antigos permanecem na origem.</p>${tools}</div>`) : ''}
      ${previousPanel ? `<div class="two-col">${favoritesPanel}${previousPanel}</div>` : favoritesPanel}
      ${U.panel('Modelos',D.active(db.templates).length ? `<ul class="row-list">${D.active(db.templates).map(item=>`<li><div class="row-copy"><strong>${esc(item.name)}</strong><small>${item.kind === 'project' ? 'Projeto' : 'Demanda'}</small></div>${U.action('template-delete','Excluir modelo','trash',{id:item.id,iconOnly:true,className:'ghost'})}</li>`).join('')}</ul>` : U.empty('Nenhum modelo salvo.','','layers'))}</div>`);
  }
  function showPrevious() {
    const entries = previousRecords().sort(([,a],[,b])=>String(b.archivedAt).localeCompare(String(a.archivedAt)));
    U.detail('Registros anteriores',entries.length ? `<ul class="row-list">${entries.map(([key,item])=>`<li><div class="row-copy"><strong>${esc(labelOf(item))}</strong><small>${esc(collectionLabels[key])}</small></div>
      <div class="toolbar">${U.action('previous-restore','Restaurar','refresh',{id:item.id,value:key})}
      ${S.hasFinance() && ['clients','leads'].includes(key) ? U.action('privacy-record','Dados pessoais','user',{id:item.id,value:key}) : ''}
      ${A.canRemove(key) ? U.action('previous-delete','Excluir registro','trash',{id:item.id,value:key,iconOnly:true,className:'ghost'}) : ''}</div></li>`).join('')}</ul>` : U.empty('Nenhum registro anterior para recuperar.','','list'));
  }

  async function myPrivacy() {
    const dialog = U.detail('Meus dados', U.loading('Carregando seus dados'));
    let data;
    try { data = await S.myData(); }
    catch (error) {
      if (dialog.open && dialog.querySelector('h2')?.textContent === 'Meus dados') U.detail('Meus dados', U.empty('Não foi possível consultar seus dados.', error.message, 'alert', U.action('privacy-own','Tentar novamente','refresh')));
      return;
    }
    if (!dialog.open || dialog.querySelector('h2')?.textContent !== 'Meus dados') return;
    const accessAcceptance = data.accessRequest?.acceptance;
    const accepted = data.legalAcceptances?.[S.POLICY_VERSION] || (accessAcceptance?.terms === S.POLICY_VERSION && accessAcceptance?.privacy === S.POLICY_VERSION);
    U.detail('Meus dados', `<div class="stack">
      <p>${esc(data.account.name)}${data.account.email ? ` · ${esc(data.account.email)}` : ''}</p>
      ${S.local ? '' : `<p class="muted">${accepted ? `Aceite registrado para a versão ${S.POLICY_VERSION}.` : `Versão vigente dos documentos · ${S.POLICY_VERSION}`}</p>`}
      <div class="toolbar">${U.action('privacy-export-own','Exportar meus dados (JSON)','download')}
      ${S.local || accepted ? '' : U.action('privacy-accept','Registrar aceite','check')}
      ${S.local || data.privacyRequest ? '' : U.action('privacy-delete-account','Solicitar exclusão da conta e dos dados','trash',{className:'danger'})}</div>
      ${data.privacyRequest ? '<p role="status">Solicitação de exclusão enviada à administração.</p>' : ''}${legalLinks}</div>`);
  }

  function subject(id, type) {
    if (!S.hasFinance()) throw new Error('Seu perfil não tem acesso à exportação e anonimização de cadastros.');
    return D.subjectData(db,type,id);
  }

  function recordPrivacy(id, type) {
    const { record } = subject(id,type);
    U.detail('Dados pessoais do cadastro',`<div class="stack"><p>${esc(labelOf(record))}</p><div class="toolbar">
      ${U.action('privacy-export-record','Exportar cadastro (JSON)','download',{id,value:type})}
      ${record.anonymizedAt ? '' : U.action('privacy-anonymize','Anonimizar cadastro','trash',{id,value:type,className:'danger'})}</div>
      ${record.anonymizedAt ? '<p class="muted">Cadastro anonimizado.</p>' : ''}</div>`);
  }

  async function privacyQueue() {
    const requests = await S.privacyRequests();
    U.detail('Solicitações de privacidade', U.table(['Conta','E-mail','Solicitação','Recebida em'], requests.map(item=>[
      `<strong>${esc(item.name)}</strong><br><small>${esc(item.uid)}</small>`, esc(item.email), 'Exclusão de conta e dados',
      typeof item.requestedAt === 'number' ? esc(new Date(item.requestedAt).toLocaleString('pt-BR')) : '—'
    ]), U.empty('Nenhuma solicitação pendente.')));
  }
  function branding() {
    if (!S.isAdmin()) return;
    U.form({
      title:'Identidade do estúdio', fields:U.input('Símbolo','symbol',{type:'file',accept:'image/png,image/jpeg,image/webp,image/gif',optional:true,span:true})
        +U.input('Assinatura','wordmark',{type:'file',accept:'image/png,image/jpeg,image/webp,image/gif',optional:true,span:true})
        +'<label class="check-field full"><input name="restore" type="checkbox">Usar identidade padrão</label>',
      save:async fields=>{
        const next = {};
        for (const [field,key] of [['symbol','symbolData'],['wordmark','wordmarkData']]) {
          if (fields[field]?.size) {
            next[key] = (await processMediaFile(fields[field],768)).data;
            if (!safeImage(next[key])) throw new Error('Selecione um arquivo de imagem compatível.');
          }
          if (fields.restore) next[key] = '';
        }
        await A.save(data=>{data.brandSettings={...data.brandSettings,...next};},{message:'Identidade salva.'});
      }
    });
  }
  async function importData(fileData) {
    const source = fileData?.bow_studio_v7 || fileData;
    if (!source) throw new Error('Nenhum registro anterior encontrado nesta origem.');
    if (!S.hasRecords(source)) throw new Error('O arquivo não contém registros do B0W Studio.');
    const sample = D.migrateLegacy(source);
    const authorized = await U.confirm('Migrar dados para este workspace?',
      `O backup contém ${sample.clients.length} clientes, ${sample.services.length} demandas e ${sample.projects.length} projetos. Os dados de origem serão preservados.`, 'Migrar');
    if (!authorized) return false;
    A.accept(await S.migrate(source));
    A.toast('Dados migrados.');
    return true;
  }
  async function members() {
    const dialog = U.detail('Acessos ao workspace', U.loading('Carregando acessos'));
    const result = await Promise.all([S.members(), S.accessRequests()]).catch(error => {
      if (dialog.open) U.detail('Acessos ao workspace', U.empty('Não foi possível carregar os acessos.', error.message, 'alert', U.action('members-open','Tentar novamente','refresh')));
      return null;
    });
    if (!result || !dialog.open || dialog.querySelector('#recordTitle')?.textContent !== 'Acessos ao workspace') return;
    const [entries, requests] = result;
    const waiting = requests.filter(request => !entries.some(member => member.uid === request.uid));
    U.detail('Acessos ao workspace',`<div class="stack">
      <section aria-label="Cadastros pendentes" class="stack"><h3>Cadastros pendentes</h3>
      ${waiting.length ? `<ul class="row-list">${waiting.map(request => `<li><div class="row-copy"><strong>${esc(request.name)}</strong><small>${esc(request.email)}</small></div>
        ${U.action('member-edit','Aprovar cadastro','check',{id:request.uid,value:JSON.stringify({ name: request.name, pending: true })})}</li>`).join('')}</ul>`
        : '<p class="muted">Nenhum cadastro aguardando aprovação.</p>'}</section>
      <h3>Contas com acesso</h3>
      ${U.action('member-edit','Vincular conta','plus',{className:'primary'})}
      ${entries.length ? `<ul class="row-list">${entries.map(user=>`<li><div class="row-copy"><strong>${esc(user.name || user.uid)}</strong><small>${esc(S.ROLES[user.role])}</small><small>${esc(user.uid)}</small></div>${user.uid === S.profile.uid ? '<span class="muted">Sua conta</span>' : U.action('member-edit','Editar acesso','edit',{id:user.uid,value:JSON.stringify(user)})}</li>`).join('')}</ul>` : U.empty('Nenhum acesso cadastrado.')}</div>`);
  }
  function memberEditor(id,value) {
    if (!S.isAdmin() || S.local) return;
    const current = value ? JSON.parse(value) : {};
    U.form({
      title:current.pending ? 'Aprovar cadastro' : id ? 'Editar acesso' : 'Vincular conta',
      fields:(id ? '' : U.input('UID da conta','uid',{span:true}))+U.input('Nome','name',{value:current.name,span:true})
        +U.input('Perfil','role',{choices:Object.entries(S.ROLES),value:current.role || 'operations',span:true}),
      submit:current.pending ? 'Aprovar acesso' : 'Salvar',
      save:async fields=>{
        if (!fields.name.trim()) throw new Error('Informe o nome.');
        await S.setMember(id || fields.uid.trim(),{name:fields.name.trim(),role:fields.role});
        A.toast('Acesso atualizado.');
      },
      after:()=>{members().catch(error=>A.toast(error.message,true));}
    });
  }
  A.register('settings',render);
  document.querySelector('#view').addEventListener('change', event => {
    if (event.target.id !== 'headingFont') return;
    const font = event.target.value;
    A.setPref('heading-font', font);
    document.querySelector('#appShell').dataset.headingFont = font;
  });
  A.handle('privacy-own',myPrivacy);
  A.handle('privacy-queue',privacyQueue);
  A.handle('privacy-export-own',async () => {
    const data = await S.myData();
    const preferences = {};
    try {
      const prefix = `bow-ui:${data.account.uid}:`;
      for (const key of Object.keys(localStorage).filter(key => key.startsWith(prefix))) {
        const name = key.slice(prefix.length);
        preferences[name] = A.pref(name,null);
      }
    } catch (_) { /* O armazenamento local pode estar indisponível. */ }
    jsonDownload('meus-dados-bow-studio.json',{...data,preferences});
  });
  A.handle('privacy-accept',async () => {
    if (!await U.confirm('Registrar aceite?',`Confirme que você leu e aceita os Termos de Uso e a Política de Privacidade na versão ${S.POLICY_VERSION}.`,'Aceitar documentos')) return;
    await S.recordAcceptance();
    await myPrivacy();
  });
  A.handle('privacy-delete-account',async () => {
    if (!await U.confirm('Solicitar exclusão?', 'A administração receberá o pedido para avaliar a exclusão da conta e dos dados pessoais e as obrigações de retenção.', 'Enviar solicitação')) return;
    await S.requestAccountDeletion();
    await myPrivacy();
  });
  A.handle('privacy-record',recordPrivacy);
  A.handle('privacy-export-record',(id,type) => jsonDownload(type === 'clients' ? 'dados-do-cliente.json' : 'dados-da-oportunidade.json',subject(id,type)));
  A.handle('privacy-anonymize',async (id,type) => {
    const { record } = subject(id,type);
    const detail = `Os campos pessoais de “${labelOf(record)}” e os anexos do cadastro serão removidos. Os IDs e os vínculos com registros independentes serão preservados. Revise dados pessoais em textos e documentos associados.`;
    if (!await U.confirm('Anonimizar cadastro?', detail, 'Anonimizar')) return;
    await A.save(data => {
      D.anonymizeSubject(data,type,id);
      A.log(data,type === 'clients' ? 'Anonimizou cadastro de cliente' : 'Anonimizou cadastro de oportunidade',type === 'clients' ? 'client-open' : 'lead-open',id);
    }, { message: 'Cadastro anonimizado.' });
    recordPrivacy(id,type);
  });
  A.handle('branding-edit',branding);
  A.handle('backup-export',()=>{
    if (S.hasFinance()) U.download(`B0W-Studio-backup-${D.nowDay()}.json`,JSON.stringify(db,null,2),'application/json');
  });
  A.handle('backup-import',()=>U.form({
    title:'Importar backup', fields:U.input('Arquivo do workspace','file',{type:'file',accept:'application/json,.json',span:true}),
    submit:'Validar backup',save:async fields=>{
      let source;
      try { source=JSON.parse(await fields.file.text()); } catch (_) { throw new Error('Selecione um JSON válido.'); }
      return importData(source);
    }}));
  A.handle('migrate-cloud',()=>S.legacyCloud().then(importData));
  A.handle('migrate-device',()=>S.legacyDevice().then(importData));
  A.handle('previous-open',showPrevious);
  A.handle('previous-restore',async (id,key)=>{
    if (!previousCollections().includes(key)) return;
    const item = D.find(db[key],id);
    if (!item?.archivedAt) return;
    await A.save(data=>{D.find(data[key],id).archivedAt='';},{message:'Registro restaurado.'});
    showPrevious();
  });
  A.handle('previous-delete',async (id,key)=>{
    if (D.find(db[key],id)?.archivedAt && await A.remove(key,id)) showPrevious();
  });
  A.handle('template-delete',(id,_,button)=>A.remove('templates',id,button));
  A.handle('members-open',members);
  A.handle('member-edit',memberEditor);
  A.handle('sync-now',()=>A.poll(true));
})();
