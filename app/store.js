'use strict';

const BowStore = (() => {
  const D = BowDomain;
  const ROOT = 'bow_studio_v8';
  const TOKEN_KEY = 'bow-auth-v8';
  const POLICY_VERSION = '2026-12-02';
  const ROLES = { admin: 'Administrador', finance: 'Financeiro', operations: 'Operações' };
  // Conta principal do estúdio: recebe o perfil de administrador ao entrar com o e-mail confirmado.
  const OWNER_EMAIL = 'bowstudiorioclaro@gmail.com';
  const isOwner = email => String(email || '').trim().toLowerCase() === OWNER_EMAIL;
  const onDevice = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const local = onDevice && new URLSearchParams(location.search).get('local') === '1';
  const hasRecords = data => [...D.OPERATION, ...D.FINANCE].some(key => D.list(data?.[key]).some(row => row?.id != null));
  const hasRevision = scopes => Boolean(scopes?.operations?.revision || scopes?.finance?.revision);
  let auth, profile, accessStep, config, committed, refreshTask, pendingGoogle, generation = 0;
  let state = local ? 'Local' : 'Desconectado';
  let writing = false;
  const hasFinance = () => ['admin', 'finance'].includes(profile?.role);
  const isAdmin = () => profile?.role === 'admin';
  const current = () => D.decode(committed);
  const emit = text => { state = text; window.dispatchEvent(new Event('bow:sync')); };

  async function json(uri, options = {}) {
    const response = await fetch(uri, { cache: 'no-store', signal: AbortSignal.timeout(20000), ...options });
    return { response, data: await response.json().catch(() => null), etag: response.headers.get('ETag') };
  }

  async function configure() {
    if (config) return config;
    const { data } = await json('./firebase-config.json');
    if (typeof data?.apiKey !== 'string' || !data.apiKey.trim() || !/^https:\/\/[a-z\d-]+(?:\.[a-z\d-]+)*\.(firebaseio\.com|firebasedatabase\.app)\/?$/i.test(data.databaseURL || '')) {
      throw new Error('O acesso na nuvem precisa da configuração Web do Firebase. Peça ao responsável pelo projeto para concluir a configuração.');
    }
    config = {
      apiKey: data.apiKey.trim(),
      databaseURL: data.databaseURL.replace(/\/$/, ''),
      googleClientId: /^[\w-]+\.apps\.googleusercontent\.com$/.test(data.googleClientId || '') ? data.googleClientId : '',
      agentsEndpoint: /^https:\/\/(?:[a-z\d-]+\.cloudfunctions\.net\/bowAgents|bowagents-[a-z\d-]+\.a\.run\.app\/?)$/i.test(data.agentsEndpoint || '') ? data.agentsEndpoint : ''
    };
    return config;
  }

  function remember() {
    try {
      sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ refreshToken: auth.refreshToken, email: auth.email, name: auth.name, policyVersion: auth.policyVersion }));
    } catch (_) { /* A sessão ainda vale nesta aba. */ }
  }

  async function idToken(force = false) {
    if (!auth) throw new Error('Entre novamente para continuar.');
    if (!force && auth.idToken && auth.expires > Date.now() + 60000) return auth.idToken;
    if (refreshTask) return refreshTask;
    const session = auth;
    refreshTask = (async () => {
      const { apiKey } = await configure();
      const { response, data } = await json(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST', body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: session.refreshToken })
      });
      if (!response.ok || !data?.id_token) {
        const error = new Error('Sessão expirada. Entre novamente.'); error.sessionExpired = true; throw error;
      }
      if (auth !== session) throw new Error('A sessão foi encerrada.');
      Object.assign(session, { uid: data.user_id, idToken: data.id_token, refreshToken: data.refresh_token, expires: Date.now() + Number(data.expires_in) * 1000 });
      remember();
      return session.idToken;
    })();
    try { return await refreshTask; } finally { refreshTask = null; }
  }

  async function authRequest(method, body, fallback) {
    const { apiKey } = await configure();
    const { response, data } = await json(`https://identitytoolkit.googleapis.com/v1/accounts:${method}?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Firebase-Locale': 'pt-BR' },
      body: JSON.stringify(body)
    });
    if (!response.ok || !data) {
      const code = data?.error?.message?.split(':')[0].trim();
      const message = {
        EMAIL_EXISTS: 'Este e-mail já está cadastrado. Entre com sua conta ou use a recuperação de senha.',
        INVALID_EMAIL: 'Informe um endereço de e-mail válido.',
        WEAK_PASSWORD: 'Use uma senha que cumpra os requisitos de segurança da conta.',
        PASSWORD_DOES_NOT_MEET_REQUIREMENTS: 'Use uma senha que cumpra os requisitos de segurança da conta.',
        OPERATION_NOT_ALLOWED: 'Este método de acesso precisa ser ativado no Firebase.',
        CONFIGURATION_NOT_FOUND: 'Ative o Firebase Authentication no projeto para usar o acesso na nuvem.',
        UNAUTHORIZED_DOMAIN: 'Este endereço precisa ser autorizado no Firebase para entrar com Google.',
        TOO_MANY_ATTEMPTS_TRY_LATER: 'Aguarde alguns minutos antes de tentar novamente.',
        USER_DISABLED: 'O acesso não pôde ser concluído. Procure um administrador do workspace.'
      }[code];
      const error = new Error(message || fallback);
      error.code = code;
      throw error;
    }
    return data;
  }

  function saveSession(data, name = '', policyVersion) {
    if (!data.idToken || !data.localId || !data.refreshToken) throw new Error('O Firebase não retornou uma sessão válida.');
    auth = { uid: data.localId, email: data.email, name: name || data.displayName || '', idToken: data.idToken, verified: data.emailVerified === true, policyVersion,
      refreshToken: data.refreshToken, expires: Date.now() + Number(data.expiresIn) * 1000 };
    remember();
  }

  async function remote(path, options) {
    const { databaseURL } = await configure();
    const token = await idToken();
    const request = await json(`${databaseURL}/${path}.json?auth=${encodeURIComponent(token)}`, options);
    if ([401, 403].includes(request.response.status)) {
      const error = new Error('Seu perfil não tem acesso a estes dados no Firebase.'); error.denied = true; throw error;
    }
    return request;
  }

  async function remoteValue(path) {
    const request = await remote(path);
    if (!request.response.ok) throw new Error('O Firebase não respondeu. Tente novamente.');
    return request.data;
  }

  function openDisk() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('BowStudioWorkspaceLocal', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('workspace');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(new Error('O navegador bloqueou o armazenamento local.'));
    });
  }

  async function disk(update, entry = 'data') {
    const database = await openDisk();
    try {
      return await new Promise((resolve, reject) => {
        const transaction = database.transaction('workspace', update ? 'readwrite' : 'readonly');
        const store = transaction.objectStore('workspace');
        const get = store.get(entry);
        let result, failure;
        get.onsuccess = () => {
          try {
            result = update ? update(get.result || {}) : get.result || {};
            if (update) store.put(result, entry);
          } catch (error) { failure = error; transaction.abort(); }
        };
        transaction.oncomplete = () => resolve(result);
        transaction.onabort = () => reject(failure || new Error('O armazenamento local não conseguiu gravar a alteração.'));
        transaction.onerror = () => reject(failure || new Error('O armazenamento local não está disponível.'));
      });
    } finally { database.close(); }
  }

  async function loadProfile() {
    const session = auth;
    let member = await remoteValue(`${ROOT}/members/${encodeURIComponent(session.uid)}`);
    if (session !== auth) throw new Error('A sessão foi encerrada.');
    if (!ROLES[member?.role] && isOwner(session.email)) {
      // As regras aceitam esta gravação somente com o e-mail principal confirmado no token.
      try {
        member = await compareAndSet(`${ROOT}/members/${encodeURIComponent(session.uid)}`, existing => ROLES[existing?.role] ? existing
          : { name: String(session.name || existing?.name || 'B0W Studio').slice(0, 160), role: 'admin' });
      } catch (error) { if (!error.denied) throw error; }
      if (session !== auth) throw new Error('A sessão foi encerrada.');
    }
    if (!ROLES[member?.role]) {
      const error = new Error('Seu acesso precisa ser aprovado por um administrador do B0W Studio.');
      error.denied = true;
      error.needsAccess = true;
      throw error;
    }
    profile = { ...member, uid: auth.uid, email: auth.email };
  }

  async function checkAccess(force = false) {
    if (!auth) throw new Error('Entre novamente para continuar.');
    if (force) await idToken(true);
    try {
      await pull(true);
      accessStep = null;
      return current();
    } catch (error) {
      if (!error.needsAccess) throw error;
    }
    profile = committed = null;
    if (!auth.verified) {
      const account = await authRequest('lookup', { idToken: await idToken() }, 'Não foi possível conferir o e-mail da conta.');
      const user = account.users?.[0];
      if (user?.email) { auth.email = user.email; remember(); }
      auth.verified = user?.emailVerified === true;
    }
    if (!auth.verified) accessStep = 'verify';
    else accessStep = await remoteValue(`${ROOT}/accessRequests/${encodeURIComponent(auth.uid)}`) ? 'pending' : 'request';
    return null;
  }

  async function start() {
    if (local) {
      profile = { uid: 'local', name: 'Workspace local', role: 'admin' };
      committed = await disk();
      emit('Local');
      if (!hasRevision(committed) && !hasRecords(current())) {
        const backup = await legacyDevice();
        if (hasRecords(backup)) {
          try { return await migrate(backup, { automatic: true }); }
          catch (_) { committed = await disk(); }
        }
      }
      if (D.list(current().clients).some(D.legacyBankYield)) {
        committed = await disk(existing => {
          const data = D.decode(existing);
          if (!D.reclassifyBankYield(data)) return existing;
          const { operations, finance } = D.encode(data);
          const revision = D.uid();
          return {
            ...existing,
            operations: { ...existing.operations, clients: operations.clients, metadata: operations.metadata, revision },
            finance: { ...existing.finance, incomes: finance?.incomes || {}, cashEntries: finance?.cashEntries || {}, revision }
          };
        });
      }
      return current();
    }
    try {
      const saved = JSON.parse(sessionStorage.getItem(TOKEN_KEY));
      if (!saved?.refreshToken) return null;
      auth = saved;
      await idToken();
      return await checkAccess();
    } catch (error) { logout(); throw error; }
  }

  function googleAssertion(credential, idToken) {
    return authRequest('signInWithIdp', {
      postBody: new URLSearchParams({ id_token: credential, providerId: 'google.com' }).toString(),
      requestUri: location.origin + location.pathname,
      returnSecureToken: true,
      returnIdpCredential: true,
      ...(idToken ? { idToken } : {})
    }, 'Não foi possível entrar com Google. Tente novamente ou use sua senha.');
  }

  async function signIn(email, password, linkGoogle = false) {
    let data = await authRequest('signInWithPassword', { email, password, returnSecureToken: true },
      'Confira seu e-mail e senha e tente novamente.');
    if (linkGoogle) {
      if (!pendingGoogle || pendingGoogle.expiresAt <= Date.now()) throw new Error('Inicie a vinculação pelo botão do Google novamente.');
      if (data.email?.toLowerCase() !== pendingGoogle.email.toLowerCase()) throw new Error('Use a mesma conta selecionada no Google para vincular o acesso.');
      const linked = await googleAssertion(pendingGoogle.credential, data.idToken);
      if (linked.needConfirmation || linked.localId !== data.localId) throw new Error('Não foi possível vincular o Google a esta conta.');
      data = linked;
    }
    pendingGoogle = null;
    saveSession(data);
    try { return await checkAccess(); } catch (error) { logout(); throw error; }
  }

  async function signInGoogle(credential) {
    pendingGoogle = null;
    if (!credential) throw new Error('O Google não retornou uma credencial válida.');
    const data = await googleAssertion(credential);
    if (data.needConfirmation && data.email) {
      pendingGoogle = { credential, email: data.email, expiresAt: Date.now() + 5 * 60000 };
      return { linkEmail: data.email };
    }
    saveSession(data);
    try { return { state: await checkAccess() }; } catch (error) { logout(); throw error; }
  }

  const googleClientId = async () => (await configure()).googleClientId;

  async function resetPassword(email) {
    try {
      await authRequest('sendOobCode', { requestType: 'PASSWORD_RESET', email }, 'Não foi possível solicitar o link de recuperação agora.');
    } catch (error) {
      if (error.code !== 'EMAIL_NOT_FOUND' && error.code !== 'USER_NOT_FOUND') throw error;
    }
  }

  async function signInLocal(username, password) {
    const { response } = await json('./local-login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password })
    });
    if (response.status === 401) throw new Error('Usuário ou senha incorretos.');
    if (response.status === 503) throw new Error('Configure BOW_LOCAL_ADMIN_PASSWORD em .env.local e reinicie o servidor local.');
    if (response.status !== 204) throw new Error('A prévia estática não autentica usuários locais. Inicie o projeto com npm start e abra o endereço que aparecer no terminal.');
  }

  async function register(name, email, password, accepted) {
    if (!name || name.length > 160) throw new Error('Informe seu nome.');
    if (password.length < 8) throw new Error('Use pelo menos 8 caracteres na senha.');
    if (!accepted) throw new Error('Leia e aceite os Termos de Uso e a Política de Privacidade.');
    const data = await authRequest('signUp', { email, password, returnSecureToken: true }, 'Não foi possível criar a conta agora.');
    saveSession(data, name, POLICY_VERSION);
    accessStep = 'verify';
  }

  async function sendVerification() {
    if (accessStep !== 'verify') throw new Error('Entre na conta para confirmar seu e-mail.');
    await authRequest('sendOobCode', { requestType: 'VERIFY_EMAIL', idToken: await idToken() }, 'Não foi possível enviar o e-mail de confirmação.');
  }

  async function requestAccess(name, accepted) {
    if (!auth || accessStep !== 'request' || !name || name.length > 160) throw new Error('Informe seu nome para solicitar acesso.');
    if (!accepted && auth.policyVersion !== POLICY_VERSION) throw new Error('Leia e aceite os Termos de Uso e a Política de Privacidade.');
    const path = `${ROOT}/accessRequests/${encodeURIComponent(auth.uid)}`;
    await compareAndSet(path, existing => existing || {
      name, email: auth.email, requestedAt: { '.sv': 'timestamp' },
      acceptance: { terms: POLICY_VERSION, privacy: POLICY_VERSION, acceptedAt: { '.sv': 'timestamp' } }
    });
    accessStep = 'pending';
  }

  function logout() {
    generation++;
    auth = profile = committed = accessStep = pendingGoogle = null;
    try { sessionStorage.removeItem(TOKEN_KEY); } catch (_) { /* Navegação privada. */ }
    emit('Desconectado');
  }

  async function pull(force = false, canApply = () => true) {
    if (writing || (!local && !auth)) return null;
    const epoch = generation;
    const oldRole = profile?.role;
    let next;
    if (local) next = await disk();
    else {
      await loadProfile();
      const path = `${ROOT}/data`;
      if (oldRole !== profile.role) { committed = null; force = true; }
      if (!force && committed) {
        const [ops, fin] = await Promise.all([
          remoteValue(`${path}/operations/revision`), hasFinance() ? remoteValue(`${path}/finance/revision`) : null
        ]);
        if (ops === (committed.operations?.revision ?? null) && fin === (committed.finance?.revision ?? null)) { emit('Sincronizado'); return null; }
      }
      next = hasFinance() ? await remoteValue(path) : { operations: await remoteValue(`${path}/operations`) };
    }
    if (epoch !== generation || writing || (oldRole === profile?.role && !canApply())) return null;
    const changed = oldRole !== profile?.role || !D.same(committed, next);
    committed = next || {};
    emit(local ? 'Local' : 'Sincronizado');
    return changed ? current() : null;
  }

  async function compareAndSet(path, update) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const snapshot = await remote(path, { headers: { 'X-Firebase-ETag': 'true' } });
      if (!snapshot.response.ok || !snapshot.etag) throw new Error('Não foi possível obter a versão atual no Firebase.');
      const draft = update(snapshot.data);
      if (D.same(draft, snapshot.data)) return draft;
      const result = await remote(path, {
        method: 'PUT', headers: { 'Content-Type': 'application/json', 'if-match': snapshot.etag }, body: JSON.stringify(draft ?? null)
      });
      if (result.response.ok) return result.data ?? draft;
      if (result.response.status !== 412) break;
    }
    throw new Error('Não foi possível confirmar a gravação. Atualize e tente novamente.');
  }

  async function save(db) {
    if (!profile || writing) throw new Error('Aguarde a gravação em andamento.');
    writing = true;
    generation++;
    let success = false;
    emit(local ? 'Salvando' : 'Sincronizando');
    const before = D.encode(current());
    const after = D.encode(db);
    const opsChanged = !D.same(before.operations, after.operations);
    const financeChanged = !D.same(before.finance, after.finance);
    const needsFullData = D.needsFullData(before, after);
    const sequence = D.uid();
    function updateScope(scope, existing) {
      const remoteData = existing ? Object.fromEntries(Object.entries(existing).filter(([name]) => name !== 'revision')) : undefined;
      const updated = D.rebase(before[scope], after[scope], D.clean(remoteData));
      if (scope === 'operations') {
        D.validateMergedOperations(updated, remoteData);
        D.validateLinks({ operations: updated }, { operations: remoteData });
      }
      return { ...updated, revision: sequence };
    }
    try {
      if ((financeChanged || needsFullData) && !hasFinance()) throw new Error('A alteração inclui dados restritos ao financeiro.');
      if (!opsChanged && !financeChanged) { success = true; return current(); }
      const update = existing => {
        const next = { ...existing,
          ...(opsChanged ? { operations: updateScope('operations', existing?.operations) } : {}),
          ...(financeChanged ? { finance: updateScope('finance', existing?.finance) } : {})
        };
        D.validateLinks(next, existing);
        return next;
      };
      const path = `${ROOT}/data`;
      if (local) committed = await disk(update);
      else if (needsFullData || (opsChanged && financeChanged)) committed = await compareAndSet(path, update);
      else {
        const scope = opsChanged ? 'operations' : 'finance';
        const value = await compareAndSet(`${path}/${scope}`, remoteData => updateScope(scope, remoteData));
        committed = { ...committed, [scope]: value };
      }
      success = true;
      return current();
    } finally { writing = false; emit(local ? 'Local' : success ? 'Sincronizado' : 'Sincronização pendente'); }
  }

  async function legacyCloud() {
    if (!isAdmin() || local) throw new Error('A migração da nuvem exige uma conta administradora.');
    return remoteValue('bow_studio_v7');
  }

  async function legacyDevice() {
    let legacy;
    try { legacy = JSON.parse(localStorage.getItem('bow_studio_db_v7')); } catch (_) { /* O cache do navegador pode estar indisponível. */ }
    const candidate = await new Promise(resolve => {
      const request = indexedDB.open('BowStudioFastCache');
      request.onupgradeneeded = () => request.transaction.abort();
      request.onerror = () => resolve(null);
      request.onsuccess = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains('store')) { database.close(); resolve(null); return; }
        const get = database.transaction('store').objectStore('store').get('bow_db');
        get.onsuccess = () => { resolve(get.result); database.close(); };
        get.onerror = () => { resolve(null); database.close(); };
      };
    });
    return [candidate, legacy].filter(hasRecords).sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))[0];
  }

  async function migrate(source, { automatic = false } = {}) {
    if (!isAdmin() || !source || typeof source !== 'object' || !('clients' in source || 'services' in source || 'incomes' in source || 'expenses' in source)) {
      throw new Error('Selecione um backup válido do B0W Studio.');
    }
    if (!hasRecords(source)) throw new Error('Este backup não contém registros.');
    for (const name of [...D.OPERATION, ...D.FINANCE]) {
      if (source[name] != null && typeof source[name] !== 'object') throw new Error(`A coleção ${name} não é válida no backup.`);
      const keys = new Set();
      for (const row of D.list(source[name])) {
        if (row.id == null || row.id === '' || !['number', 'string'].includes(typeof row.id) || keys.has(String(row.id))) {
          throw new Error(`Confira os IDs da coleção ${name} antes de migrar.`);
        }
        keys.add(String(row.id));
      }
    }
    const migrated = D.migrateLegacy(source);
    if (local) D.reclassifyBankYield(migrated);
    migrated.metadata.importedAt = new Date().toISOString();
    const write = existing => {
      const stored = D.decode(existing);
      if (automatic && (hasRevision(existing) || hasRecords(stored))) return existing;
      if (hasRecords(stored)) throw new Error('Este workspace já contém dados. Use um workspace vazio para restaurar um backup.');
      const serialized = D.encode({
        ...migrated,
        brandSettings: stored.brandSettings || migrated.brandSettings,
        invoiceDefaults: { ...migrated.invoiceDefaults, ...stored.invoiceDefaults },
        metadata: { ...stored.metadata, ...migrated.metadata }
      });
      const revision = D.uid();
      return { operations: { ...serialized.operations, revision }, finance: { ...serialized.finance, revision } };
    };
    writing = true;
    try { committed = local ? await disk(write) : await compareAndSet(`${ROOT}/data`, write); return current(); }
    finally { writing = false; }
  }

  async function members() {
    if (!isAdmin() || local) return [];
    return Object.entries(await remoteValue(`${ROOT}/members`) || {}).map(([uid, member]) => ({ uid, ...member }));
  }

  async function accessRequests() {
    if (!isAdmin() || local) return [];
    return Object.entries(await remoteValue(`${ROOT}/accessRequests`) || {}).map(([uid, request]) => ({ uid, ...request }));
  }

  async function setMember(uid, profileData) {
    if (!isAdmin() || local || uid === auth.uid || !/^[\w-]{1,128}$/.test(uid) || !ROLES[profileData.role]) throw new Error('Informe um UID válido de outra conta da equipe.');
    await compareAndSet(`${ROOT}/members/${uid}`, () => ({ name: profileData.name, role: profileData.role }));
  }

  async function myData() {
    if (!profile) throw new Error('Entre para consultar seus dados.');
    const account = { uid: profile.uid, name: profile.name, role: profile.role, email: profile.email || '' };
    if (local) return { account };
    const uid = encodeURIComponent(profile.uid);
    const [accessRequest, legalAcceptances, privacyRequest] = await Promise.all([
      remoteValue(`${ROOT}/accessRequests/${uid}`), remoteValue(`${ROOT}/legalAcceptances/${uid}`), remoteValue(`${ROOT}/privacyRequests/${uid}`)
    ]);
    return { account, accessRequest, legalAcceptances, privacyRequest };
  }

  async function recordAcceptance() {
    if (!profile || local) throw new Error('Entre com sua conta para registrar o aceite.');
    await compareAndSet(`${ROOT}/legalAcceptances/${encodeURIComponent(profile.uid)}/${POLICY_VERSION}`, existing => existing || {
      terms: POLICY_VERSION, privacy: POLICY_VERSION, acceptedAt: { '.sv': 'timestamp' }
    });
  }

  async function requestAccountDeletion() {
    if (!profile || local) throw new Error('Entre com sua conta para solicitar a exclusão.');
    await compareAndSet(`${ROOT}/privacyRequests/${encodeURIComponent(profile.uid)}`, existing => existing || {
      type: 'delete-account', requestedAt: { '.sv': 'timestamp' }, name: profile.name, email: profile.email
    });
  }

  async function privacyRequests() {
    if (!isAdmin() || local) throw new Error('Somente administradores podem consultar as solicitações.');
    return Object.entries(await remoteValue(`${ROOT}/privacyRequests`) || {}).map(([uid, request]) => ({ uid, ...request }));
  }

  // Briefings: o link público e a resposta do cliente ficam fora de `data`, com acesso pelo token do link.
  const tokenPath = (node, token) => {
    if (!/^[A-Za-z0-9_-]{20,40}$/.test(String(token || ''))) throw new Error('O link do briefing é inválido.');
    return `${ROOT}/${node}/${token}`;
  };
  function member() { if (!profile) throw new Error('Entre com sua conta para gerenciar briefings.'); }

  async function publishBriefing(token, link) {
    member();
    const path = tokenPath('briefingLinks', token);
    if (local) { await disk(all => ({ ...all, [token]: link }), 'briefingLinks'); return; }
    await compareAndSet(path, () => link);
  }

  async function closeBriefing(token, status = 'closed') {
    member();
    const path = tokenPath('briefingLinks', token);
    if (local) { await disk(all => all[token] ? { ...all, [token]: { ...all[token], status } } : all, 'briefingLinks'); return; }
    await compareAndSet(path, existing => existing ? { ...existing, status } : existing);
  }

  async function removeBriefingPublic(token) {
    member();
    for (const node of ['briefingResponses', 'briefingLinks']) {
      const path = tokenPath(node, token);
      if (local) await disk(all => { const next = { ...all }; delete next[token]; return next; }, node);
      else await compareAndSet(path, () => null);
    }
  }

  async function removeBriefingResponse(token) {
    member();
    const path = tokenPath('briefingResponses', token);
    if (local) await disk(all => { const next = { ...all }; delete next[token]; return next; }, 'briefingResponses');
    else await compareAndSet(path, () => null);
  }

  async function briefingResponses() {
    member();
    if (local) return await disk(null, 'briefingResponses') || {};
    return await remoteValue(`${ROOT}/briefingResponses`) || {};
  }

  const agentsAvailable = async () => Boolean(!local && profile && (await configure()).agentsEndpoint);
  async function askAgent(body) {
    if (!await agentsAvailable()) throw new Error('O endpoint dos agentes ainda precisa ser configurado.');
    const { response, data } = await json(config.agentsEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await idToken()}` },
      signal: AbortSignal.timeout(120000),
      body: JSON.stringify(body)
    });
    if (!response.ok || typeof data?.message !== 'string') throw new Error(data?.error || 'Não foi possível consultar o agente.');
    return data;
  }

  return { local, onDevice, ROLES, POLICY_VERSION, hasRecords, current, hasFinance, isAdmin, start, signIn, signInGoogle, googleClientId, resetPassword, signInLocal, register, sendVerification, checkAccess, requestAccess,
    logout, pull, save, migrate, legacyCloud, legacyDevice, members, accessRequests, setMember, myData, recordAcceptance, requestAccountDeletion, privacyRequests, agentsAvailable, askAgent,
    publishBriefing, closeBriefing, removeBriefingPublic, removeBriefingResponse, briefingResponses, OWNER_EMAIL, isOwner,
    get access() { return accessStep && { step: accessStep, name: auth.name, email: auth.email, acceptedPolicies: auth.policyVersion === POLICY_VERSION }; },
    get writing() { return writing; }, get profile() { return profile; }, get state() { return state; } };
})();
