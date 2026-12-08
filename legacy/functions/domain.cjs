'use strict';

const BowDomain = (() => {
  const STATUSES = ['Pendente', 'Em andamento', 'Agendado', 'Aguardando aprovação', 'Aguardando material', 'Concluído', 'Pausado'];
  const PROJECT_STATUSES = ['Planejado', 'Em andamento', 'Aguardando aprovação', 'Pausado', 'Concluído', 'Cancelado'];
  const LEAD_STAGES = ['Novo lead', 'Primeiro contato', 'Reunião agendada', 'Diagnóstico', 'Proposta enviada', 'Negociação', 'Contrato fechado', 'Perdido'];
  const PRIORITIES = ['Baixa', 'Normal', 'Alta', 'Urgente'];
  const EDITORIAL_STAGES = ['Planejamento', 'Criação', 'Revisão', 'Aprovação', 'Agendamento', 'Publicação'];
  const CONTENT_TYPES = ['Feed', 'Carrossel', 'Stories', 'Reels'];
  const OPERATION = ['clients', 'services', 'projects', 'events', 'leads', 'campaigns', 'briefings', 'team', 'templates', 'activity'];
  const FINANCE = ['incomes', 'expenses', 'cashEntries', 'partners'];
  const CLIENT_LINKS = ['projects', 'services', 'events', 'leads', 'campaigns', 'briefings', 'incomes', 'expenses', 'cashEntries'];
  const PROJECT_LINKS = ['services', 'leads', 'briefings', 'incomes', 'expenses', 'cashEntries'];
  const PRIVATE_RECORDS = { clients: 'clientPrivate', campaigns: 'campaignCosts', leads: 'leadValues' };
  const FINANCIAL_DELETIONS = ['clients', 'projects', 'campaigns', 'leads', ...FINANCE];
  const RECORD_ACTIONS = {
    clients: ['client-open'], projects: ['project-open'], services: ['demand-open', 'social-open'],
    events: ['meeting-edit'], leads: ['lead-open'], campaigns: ['campaign-edit'], briefings: ['briefing-open']
  };
  const CLIENT_PUBLIC = ['id', 'name', 'clientCategory', 'service', 'logoData', 'status', 'startDate', 'showProgress', 'ownerIds', 'createdAt', 'archivedAt', 'anonymizedAt'];
  const PRO_LABORE = 'Pagamento Pró-labore';
  const BANK_YIELD = 'Rendimento bancário';
  const list = value => (Array.isArray(value) ? value : Object.values(value || {})).filter(item => item != null);
  const active = value => list(value).filter(item => !item.archivedAt);
  const find = (value, id) => list(value).find(item => String(item.id) === String(id));
  const without = (value, id) => list(value).filter(item => String(item.id) !== String(id));
  const hasId = id => id != null && id !== '';
  const norm = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  const iso = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const dateOf = day => new Date(`${day}T12:00:00`);
  const shift = (day, amount) => { const date = dateOf(day); date.setDate(date.getDate() + amount); return iso(date); };
  const nowDay = () => iso(new Date());
  const asMonth = day => /^\d{4}-\d{2}-\d{2}$/.test(day || '') ? day.slice(0, 7) : '';
  const confirmedDate = row => row.paidAt || row.due || row.date || '';
  const monthStart = offset => { const now = new Date(); return iso(new Date(now.getFullYear(), now.getMonth() + offset, 1)); };
  const euro = value => Math.round((Number(value) || 0) * 100);
  const sum = rows => rows.reduce((total, row) => total + euro(row.value), 0) / 100;
  const isOpen = item => !item.archivedAt && !['Concluído', 'Cancelado'].includes(item.status);
  const isClosedProject = status => ['concluido', 'cancelado', 'encerrado'].includes(norm(status));
  const status = item => [...STATUSES, 'Cancelado'].includes(item.status) ? item.status : 'Pendente';
  const overdue = (item, now = new Date()) => {
    if (!item.date || !isOpen(item)) return false;
    const day = iso(now);
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    return item.date < day || (item.date === day && /^\d{2}:\d{2}$/.test(item.time || '') && item.time < time);
  };
  const key = id => `r_${encodeURIComponent(String(id)).replace(/\./g, '%2E')}`;
  const rows = value => Object.fromEntries(list(value).map(item => [key(item.id), item]));
  const pick = (record, columns) => Object.fromEntries(Object.entries(record || {}).filter(([column]) => columns.includes(column)));
  const omit = (record, columns) => Object.fromEntries(Object.entries(record || {}).filter(([column]) => !columns.includes(column)));
  const collection = (target, names) => Object.fromEntries(names.map(name => [name, list(target?.[name])]));
  const uid = () => crypto.randomUUID();
  const rowId = () => { const [high, low] = crypto.getRandomValues(new Uint32Array(2)); return (high & 0xfffff) * 2 ** 32 + low + 1; };
  const clientOf = (db, record) => record.clientId != null && record.clientId !== ''
    ? find(db.clients, record.clientId)
    : active(db.clients).find(client => norm(client.name) === norm(record.client || record.clientName));
  const forClient = (db, value, id) => active(value).filter(row => String(clientOf(db, row)?.id) === String(id));
  const getOwners = item => list(item.ownerIds).length ? list(item.ownerIds).map(String) : item.responsiblePartnerId ? [`p-${item.responsiblePartnerId}`] : [];

  function canRemove(name, hasFinance) {
    return name !== 'activity' && (OPERATION.includes(name) || FINANCE.includes(name)) && (hasFinance || !FINANCIAL_DELETIONS.includes(name));
  }

  function editable(records, id) {
    if (!hasId(id)) return null;
    const record = find(records, id);
    if (!record || record.archivedAt) throw new Error('Este registro não está mais disponível.');
    return record;
  }

  function* clientLinks(data, client) {
    const name = norm(client.name);
    for (const collection of CLIENT_LINKS) {
      for (const item of list(data[collection])) {
        const linked = hasId(item.clientId) ? String(item.clientId) === String(client.id)
          : name && norm(item.client || item.clientName) === name;
        if (linked) yield [collection, item];
      }
    }
  }

  const legacyBankYield = client => hasId(client.id) && !client.archivedAt && norm(client.name) === 'rendimento banco ajuste';

  function reclassifyBankYield(data, at = new Date().toISOString()) {
    const clients = list(data.clients).filter(legacyBankYield);
    if (clients.length !== 1) return false;
    const [client] = clients;
    const clientId = String(client.id);
    if (String(data.metadata?.bankYieldMigration?.clientId) === clientId || client.contractPdfData || client.contractPdfUrl || euro(client.value)) return false;

    const links = [...clientLinks(data, client)].filter(([, entry]) => !entry.archivedAt);
    if (links.some(([type, row]) => !['incomes', 'cashEntries'].includes(type) || hasId(row.projectId) || row.invoiceRef ||
      (type === 'cashEntries' && row.type !== 'in'))) return false;

    const incomes = new Set(links.filter(([type]) => type === 'incomes').map(([, row]) => row));
    const manual = new Set(links.filter(([type]) => type === 'cashEntries').map(([, row]) => row));
    const received = [...incomes].filter(row => row.status === 'Recebido');
    const cashEntries = list(data.cashEntries);
    if (received.some(row => !asMonth(confirmedDate(row)) || !Number.isFinite(Number(row.value)) || euro(row.value) <= 0 || find(cashEntries, row.id) ||
      active(cashEntries).some(entry => entry.type === 'in' && entry.date === confirmedDate(row) &&
        euro(entry.value) === euro(row.value) && norm(entry.description) === norm(row.description)))) return false;

    const adjusted = row => ({ ...omit(row, ['clientId', 'client', 'clientName']), category: BANK_YIELD });
    const moved = new Set(received);
    data.incomes = list(data.incomes).filter(row => !moved.has(row)).map(row => incomes.has(row) ? adjusted(row) : row);
    data.cashEntries = [
      ...cashEntries.map(row => manual.has(row) ? adjusted(row) : row),
      ...received.map(row => ({
        ...omit(adjusted(row), ['paidAt', 'due', 'status']), date: confirmedDate(row), type: 'in',
        migratedFrom: { collection: 'incomes', clientId: client.id, ...pick(row, ['status', 'due', 'paidAt', 'date']) }
      }))
    ];
    data.clients = list(data.clients).map(row => row === client ? { ...row, archivedAt: at } : row);
    data.metadata = { ...data.metadata, bankYieldMigration: { clientId: client.id, appliedAt: at } };
    return true;
  }

  function subjectData(data, collection, id) {
    if (!['clients', 'leads'].includes(collection)) throw new Error('Cadastro indisponível.');
    const record = find(data[collection], id);
    if (!record) throw new Error('Cadastro indisponível.');
    const links = collection === 'clients'
      ? [...clientLinks(data, record)].map(([type, item]) => ({ collection: type, id: item.id }))
      : [['clients', record.clientId], ['projects', record.projectId]].filter(([, id]) => hasId(id)).map(([collection, id]) => ({ collection, id }));
    return { record, links };
  }

  function anonymizeSubject(data, collection, id) {
    const { record } = subjectData(data, collection, id);
    if (record.anonymizedAt) return;
    const client = collection === 'clients';
    const label = `${client ? 'Cliente anonimizado' : 'Oportunidade anonimizada'} ${uid().slice(0, 8)}`;
    if (client) {
      for (const [, linked] of clientLinks(data, record)) {
        linked.clientId = record.id;
        if (Object.hasOwn(linked, 'client')) linked.client = label;
        if (Object.hasOwn(linked, 'clientName')) linked.clientName = label;
      }
    }
    const preserved = client ? ['id', 'createdAt', 'archivedAt', 'status', 'ownerIds', 'clientCategory']
      : ['id', 'createdAt', 'archivedAt', 'stage', 'ownerId', 'clientId', 'projectId'];
    const anonymous = { ...pick(record, preserved), [client ? 'name' : 'company']: label, anonymizedAt: new Date().toISOString() };
    data[collection] = list(data[collection]).map(item => item === record ? anonymous : item);
    for (const item of list(data.activity)) {
      if (RECORD_ACTIONS[collection].includes(item.target) && String(item.targetId) === String(id)) item.text = `Atividade de ${label.toLowerCase()}`;
    }
  }

  function removeRecord(data, name, id) {
    const record = find(data[name], id);
    if (!record) throw new Error('Este registro não está mais disponível.');
    const recordId = String(record.id);

    if (name === 'clients') {
      for (const [, item] of clientLinks(data, record)) {
        delete item.clientId;
        delete item.client;
        delete item.clientName;
      }
    }

    if (name === 'projects') {
      for (const source of PROJECT_LINKS) {
        for (const item of list(data[source])) {
          if (String(item.projectId) !== recordId) continue;
          delete item.projectId;
          if (source === 'services') {
            delete item.deliverableId;
            delete item.projectGroupId;
            delete item.assigneeId;
          }
        }
      }
    }

    if (name === 'briefings') {
      for (const source of ['projects', 'services']) {
        for (const item of list(data[source])) if (String(item.briefingId) === recordId) delete item.briefingId;
      }
    }

    if (name === 'team' || name === 'partners') {
      const ownerId = name === 'partners' ? `p-${recordId}` : recordId;
      if (name === 'partners') data.team = without(data.team, ownerId);
      clearOwner(data, ownerId);
    }

    const targets = RECORD_ACTIONS[name] || [];
    for (const item of list(data.activity)) {
      if (!targets.includes(item.target) || String(item.targetId) !== recordId) continue;
      delete item.target;
      delete item.targetId;
    }
    data[name] = without(data[name], id);
  }

  function* assignedRecords(data) {
    for (const source of ['clients', 'projects', 'services', 'leads']) {
      for (const item of list(data[source])) yield [source, item];
    }
    for (const project of list(data.projects)) {
      for (const delivery of list(project.deliverables)) {
        const location = `${project.id}/${delivery.id}`;
        for (const task of list(delivery.tasks)) {
          yield [`task/${location}`, task];
          for (const subtask of list(task.subtasks)) yield [`subtask/${location}/${task.id}`, subtask];
        }
      }
    }
  }

  function clearOwner(data, ownerId) {
    for (const [, item] of assignedRecords(data)) {
      if (list(item.ownerIds).map(String).includes(ownerId)) item.ownerIds = list(item.ownerIds).filter(id => String(id) !== ownerId);
      if (String(item.ownerId) === ownerId) delete item.ownerId;
      if (hasId(item.responsiblePartnerId) && `p-${item.responsiblePartnerId}` === ownerId) delete item.responsiblePartnerId;
    }
    for (const project of list(data.projects)) {
      const members = list(project.legacyTeam);
      const removed = members.filter(member => hasId(member.partnerId) && `p-${member.partnerId}` === ownerId);
      if (!removed.length) continue;
      project.legacyTeam = members.filter(member => !removed.includes(member));
      for (const service of list(data.services)) {
        if (String(service.projectId) === String(project.id) && find(removed, service.assigneeId)) delete service.assigneeId;
      }
    }
  }

  function unlinkDeliverable(data, project, id) {
    for (const item of list(data.services)) {
      if (String(item.projectId) !== String(project.id)) continue;
      if (String(item.deliverableId) === String(id)) delete item.deliverableId;
      if (String(item.projectGroupId) === String(id)) delete item.projectGroupId;
    }
    for (const entry of list(project.approvals)) {
      if (String(entry.deliverableId) === String(id)) delete entry.deliverableId;
    }
  }

  function needsFullData(before, after) {
    const removedParent = ['clients', 'projects', 'campaigns', 'leads'].some(name =>
      list(before.operations?.[name]).some(item => !after.operations?.[name]?.[key(item.id)]));
    return removedParent || ['incomes', 'expenses', 'cashEntries'].some(name =>
      list(after.finance?.[name]).some(item => ['clientId', 'projectId'].some(field =>
        hasId(item[field]) && String(item[field]) !== String(before.finance?.[name]?.[key(item.id)]?.[field]))));
  }

  function unresolvedLinks(scopes) {
    const data = { ...scopes?.operations, ...scopes?.finance };
    const clients = new Set(list(data.clients).map(client => String(client.id)));
    const owners = new Set(list(data.team).map(member => String(member.id)));
    const projects = new Map(list(data.projects).map(project =>
      [String(project.id), new Set(list(project.deliverables).map(delivery => String(delivery.id)))]));
    const missing = new Set();
    const check = (source, record, field, targets) => {
      const id = record[field];
      if (hasId(id) && !targets?.has(String(id))) missing.add(JSON.stringify([source, record.id, field, String(id)]));
    };
    for (const name of CLIENT_LINKS) list(data[name]).forEach(item => check(name, item, 'clientId', clients));
    for (const name of PROJECT_LINKS) list(data[name]).forEach(item => check(name, item, 'projectId', projects));
    for (const item of list(data.services)) check(`services/${item.projectId || ''}`, item, 'deliverableId', projects.get(String(item.projectId)));
    for (const [source, item] of assignedRecords(data)) {
      check(source, item, 'ownerId', owners);
      for (const ownerId of getOwners(item)) {
        if (!owners.has(ownerId)) missing.add(JSON.stringify([source, item.id, 'ownerIds', ownerId]));
      }
    }
    for (const project of list(data.projects)) {
      list(project.approvals).forEach(item => check(`approval/${project.id}`, item, 'deliverableId', projects.get(String(project.id))));
    }
    for (const [name, details] of Object.entries(PRIVATE_RECORDS)) {
      const parents = new Set(list(data[name]).map(item => String(item.id)));
      list(data[details]).forEach(item => check(details, item, 'id', parents));
    }
    return missing;
  }

  function validateLinks(draft, remote) {
    const previous = unresolvedLinks(remote);
    for (const link of unresolvedLinks(draft)) {
      if (!previous.has(link)) throw new Error('Um vínculo mudou em outro dispositivo. Atualize o workspace e tente novamente.');
    }
  }

  function blank() {
    return {
      ...collection(null, [...OPERATION, ...FINANCE]),
      serviceTags: [], brandSettings: null, invoiceDefaults: {}, nextIds: {}, legacyExtras: {}, metadata: {}
    };
  }

  function migrateLegacy(source) {
    const db = { ...blank(), ...collection(source, [...OPERATION, ...FINANCE]) };
    db.legacyExtras = { ...source.legacyExtras, ...omit(source, [...OPERATION, ...FINANCE, 'serviceTags', 'brandSettings', 'invoiceDefaults', 'nextIds', 'initialized', 'updatedAt', 'metadata', 'legacyExtras']) };
    db.serviceTags = [...new Set([...list(source.serviceTags), ...db.clients.flatMap(client => String(client.service || '').split(',').map(tag => tag.trim()).filter(Boolean))])];
    db.brandSettings = source.brandSettings || null;
    db.invoiceDefaults = source.invoiceDefaults || {};
    db.nextIds = source.nextIds || {};
    db.metadata = { ...source.metadata, schema: 8, legacyUpdatedAt: Number(source.updatedAt || source.metadata?.legacyUpdatedAt || 0) };
    const partnerIds = new Set(db.team.map(person => String(person.id)));
    for (const partner of db.partners) {
      const id = `p-${partner.id}`;
      if (!partnerIds.has(id)) db.team.push({ id, ...pick(partner, ['name', 'role', 'skills', 'photoData', 'archivedAt']) });
    }
    const projected = new Map();
    db.clients = db.clients.map(client => {
      const project = client.project;
      if (!project || !Object.keys(project).length) return client;
      const id = `legacy-${client.id}`;
      const deliverables = list(project.groups).map(group => ({ ...group, tasks: list(group.tasks) }));
      if (!find(db.projects, id)) {
        db.projects.push({
          ...omit(project, ['groups', 'team']), id, clientId: client.id,
          name: project.name || client.name, status: project.status === 'Automático' ? '' : project.status || '',
          category: project.category || (client.clientCategory === 'Projeto' ? 'Projeto pontual' : 'Escopo contratado'),
          startDate: project.startDate || client.startDate || '', endDate: project.endDate || '',
          deliverables, legacyTeam: list(project.team), files: list(project.files), ownerIds: list(project.ownerIds)
        });
      }
      projected.set(String(client.id), { id, groups: new Set(deliverables.map(group => String(group.id))), team: list(project.team) });
      return omit(client, ['project']);
    });
    for (const collectionName of ['services', 'incomes', 'expenses']) {
      db[collectionName] = db[collectionName].map(row => {
        const client = clientOf(db, row);
        if (!client) return row;
        if (collectionName !== 'services') return { ...row, clientId: client.id };
        const project = projected.get(String(client.id));
        const legacyOwner = find(project?.team, row.assigneeId);
        const responsiblePartnerId = row.responsiblePartnerId || legacyOwner?.partnerId;
        return {
          ...row, clientId: client.id, priority: row.priority || 'Normal',
          ...(responsiblePartnerId ? { responsiblePartnerId } : {}),
          ...(!row.projectId && project?.groups.has(String(row.projectGroupId)) ? { projectId: project.id, deliverableId: row.projectGroupId } : {})
        };
      });
    }
    return db;
  }

  function encode(db) {
    const operations = Object.fromEntries(OPERATION.map(name => [name, rows(db[name])]));
    const finance = Object.fromEntries(FINANCE.map(name => [name, rows(db[name])]));
    operations.clients = rows(list(db.clients).map(client => pick(client, CLIENT_PUBLIC)));
    operations.campaigns = rows(list(db.campaigns).map(campaign => omit(campaign, ['investment', 'budget'])));
    operations.leads = rows(list(db.leads).map(lead => omit(lead, ['value'])));
    operations.serviceTags = db.serviceTags;
    operations.brandSettings = db.brandSettings;
    operations.metadata = db.metadata;
    finance.clientPrivate = rows(list(db.clients).map(client => omit(client, CLIENT_PUBLIC.filter(column => column !== 'id'))).filter(item => Object.keys(item).length > 1));
    finance.campaignCosts = rows(list(db.campaigns).map(campaign => pick(campaign, ['id', 'investment', 'budget'])).filter(item => Object.keys(item).length > 1));
    finance.leadValues = rows(list(db.leads).map(lead => pick(lead, ['id', 'value'])).filter(item => Object.keys(item).length > 1));
    finance.invoiceDefaults = db.invoiceDefaults;
    finance.nextIds = db.nextIds;
    finance.legacyExtras = db.legacyExtras;
    return clean({ operations, finance }) || {};
  }

  function decode(scopes) {
    const operations = scopes?.operations || {};
    const finance = scopes?.finance || {};
    return {
      ...collection(operations, OPERATION), ...collection(finance, FINANCE),
      clients: list(operations.clients).map(client => ({ ...client, ...(finance.clientPrivate?.[key(client.id)] || {}) })),
      campaigns: list(operations.campaigns).map(campaign => ({ ...campaign, ...(finance.campaignCosts?.[key(campaign.id)] || {}) })),
      leads: list(operations.leads).map(lead => ({ ...lead, ...(finance.leadValues?.[key(lead.id)] || {}) })),
      serviceTags: list(operations.serviceTags), brandSettings: operations.brandSettings || null,
      invoiceDefaults: finance.invoiceDefaults || {}, nextIds: finance.nextIds || {}, legacyExtras: finance.legacyExtras || {}, metadata: operations.metadata || {}
    };
  }

  const plain = value => value != null && typeof value === 'object' && !Array.isArray(value);
  function clean(value) {
    if (value == null || typeof value !== 'object') return value ?? undefined;
    if (Array.isArray(value)) return value.length ? value.map(item => clean(item) ?? null) : undefined;
    const result = Object.fromEntries(Object.entries(value).flatMap(([name, entry]) => {
      const filtered = clean(entry);
      return filtered === undefined ? [] : [[name, filtered]];
    }));
    return Object.keys(result).length ? result : undefined;
  }

  function same(a, b) {
    if (a === b) return true;
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((entry, index) => same(entry, b[index]));
    return plain(a) && plain(b) && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(name => Object.hasOwn(b, name) && same(a[name], b[name]));
  }

  function rebase(base, draft, remote) {
    if (same(base, draft)) return remote;
    if (same(base, remote) || same(draft, remote)) return draft;
    if (plain(draft) && plain(remote) && (base === undefined || plain(base))) {
      return clean(Object.fromEntries([...new Set([...Object.keys(base || {}), ...Object.keys(draft), ...Object.keys(remote)])]
        .map(name => [name, rebase(base?.[name], draft[name], remote[name])])));
    }
    throw new Error('Este registro mudou em outro dispositivo. Revise a versão atual e tente novamente.');
  }

  function validateMergedOperations(draft, remote) {
    const checks = [
      ['clients', row => norm(row.name), 'Já existe um cliente com este nome.'],
      ['projects', row => `${row.clientId || ''}/${norm(row.name)}`, 'Já existe um projeto deste cliente com este nome.']
    ];
    for (const [collectionName, by, issue] of checks) {
      const old = new Map();
      for (const row of list(remote?.[collectionName])) old.set(by(row), (old.get(by(row)) || 0) + 1);
      const counts = new Map();
      for (const row of list(draft?.[collectionName])) {
        const value = by(row);
        const count = (counts.get(value) || 0) + 1;
        counts.set(value, count);
        if (count > Math.max(1, old.get(value) || 0)) throw new Error(issue);
      }
    }
  }

  function financially(db, from = '', to = '9999-12-31') {
    const incomes = active(db.incomes);
    const expenses = active(db.expenses);
    const manual = active(db.cashEntries);
    const inside = day => day >= from && day <= to;
    const received = incomes.filter(row => row.status === 'Recebido');
    const paid = expenses.filter(row => row.status === 'Pago');
    const pendingIncome = incomes.filter(row => row.status !== 'Recebido');
    const pendingExpense = expenses.filter(row => row.status !== 'Pago');
    const proLabore = paid.filter(row => row.category === PRO_LABORE);
    const transfersIn = manual.filter(row => row.type === 'in');
    const transfersOut = manual.filter(row => row.type === 'out');
    const entryTotal = sum([...received, ...transfersIn]);
    const expenseTotal = sum([...paid.filter(row => row.category !== PRO_LABORE), ...transfersOut]);
    const proLaboreTotal = sum(proLabore);
    const balance = (euro(entryTotal) - euro(expenseTotal) - euro(proLaboreTotal)) / 100;
    const receivable = sum(pendingIncome), payable = sum(pendingExpense);
    const balanceAt = day => (euro(sum([...received, ...transfersIn].filter(row => confirmedDate(row) <= day))) - euro(sum([...paid, ...transfersOut].filter(row => confirmedDate(row) <= day)))) / 100;
    return {
      balance, balanceAt, entryTotal, expenseTotal, proLaboreTotal, receivable, payable, pendingIncome, pendingExpense,
      projected: (euro(balance) + euro(receivable) - euro(payable)) / 100,
      monthlyIncome: sum(received.filter(row => inside(confirmedDate(row)))),
      monthlyExpense: sum(paid.filter(row => inside(confirmedDate(row)))),
      recurring: sum(active(db.clients).filter(client => client.status === 'Ativo' && /^serviço|recorrente/i.test(client.clientCategory || ''))),
      movements: [
        ...received.map(row => ({ ...row, date: confirmedDate(row), direction: 'in', source: 'income' })),
        ...paid.map(row => ({ ...row, date: confirmedDate(row), direction: 'out', source: 'expense' })),
        ...manual.map(row => ({ ...row, direction: row.type, source: 'cash' }))
      ].sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    };
  }

  // O status do briefing vem do envio, da resposta do cliente e da análise da equipe.
  function briefingStatus(briefing, response, now = new Date()) {
    if (!briefing || briefing.archivedAt) return 'Encerrado';
    if (briefing.reviewedAt) return 'Analisado';
    if (response?.submittedAt || briefing.respondedAt) return 'Respondido';
    if (briefing.closedAt) return 'Encerrado';
    if (!briefing.sentAt) return 'Rascunho';
    if (briefing.expiresAt && briefing.expiresAt < iso(now)) return 'Expirado';
    return 'Aguardando resposta';
  }

  function trafficMetrics({ investment, leads, clicks, impressions }) {
    const ratio = (a,b) => a !== '' && a != null && Number.isFinite(Number(a)) && Number(b) > 0 ? Number(a) / Number(b) : null;
    return { cpl: ratio(investment,leads), cpc: ratio(investment,clicks), ctr: ratio(clicks,impressions) };
  }

  function projectProgress(project, services) {
    const deliverables = active(project.deliverables).filter(delivery => delivery.status !== 'Cancelado');
    const allowed = new Set(deliverables.map(delivery => String(delivery.id)));
    const leaves = deliverables.flatMap(delivery => list(delivery.tasks).flatMap(task => {
      if (task.archivedAt || task.status === 'Cancelado') return [];
      const children = active(task.subtasks).filter(child => child.status !== 'Cancelado');
      return children.length ? children : [task];
    }));
    const linked = active(services).filter(service => String(service.projectId) === String(project.id) && allowed.has(String(service.deliverableId)) && service.status !== 'Cancelado');
    const rows = [...leaves, ...linked];
    const done = rows.filter(row => row.status === 'Concluído').length;
    return { done, total: rows.length, percent: rows.length ? Math.round(done * 100 / rows.length) : 0 };
  }

  function projectStatus(project, services) {
    if (project.status) return project.status;
    const progress = projectProgress(project, services);
    if (progress.total && progress.done === progress.total) return 'Concluído';
    const doing = active(project.deliverables).some(delivery => delivery.status !== 'Cancelado' && active(delivery.tasks).some(task => task.status === 'Em andamento' || active(task.subtasks).some(child => child.status === 'Em andamento')))
      || active(services).some(item => String(item.projectId) === String(project.id) && item.deliverableId && item.status === 'Em andamento');
    return progress.done || doing ? 'Em andamento' : 'Planejado';
  }

  function agenda(db, showFinance) {
    const result = [];
    const add = (type, date, row, label, time = '') => {
      if (date) result.push({ type, date, time: time || '', id: row.id, label, clientId: row.clientId });
    };
    for (const row of active(db.services)) {
      if (row.status === 'Cancelado') continue;
      const publication = row.editorial?.publishedAt || row.editorial?.scheduledAt;
      const publicationDay = publication?.slice(0, 10);
      const publicationTime = publication?.slice(11, 16);
      if (publicationDay !== row.date || publicationTime !== (row.time || '')) add('demand', row.date, row, row.title, row.time);
      add('publication', publicationDay, row, row.title, publicationTime);
    }
    for (const row of active(db.projects)) {
      if (row.status === 'Cancelado') continue;
      add('project', row.endDate, row, row.name);
      for (const delivery of active(row.deliverables)) if (delivery.status !== 'Cancelado') add('project', delivery.date, row, `${row.name}: ${delivery.title}`);
    }
    for (const row of active(db.events)) add('meeting', row.date, row, row.title, row.time);
    for (const row of active(db.leads)) if (!LEAD_STAGES.slice(-2).includes(row.stage)) add('lead', row.nextContact, row, row.company, row.nextTime);
    if (showFinance) {
      const financial = financially(db);
      for (const row of financial.pendingIncome) add('income', row.due, row, row.description);
      for (const row of financial.pendingExpense) add('expense', row.due, row, row.description);
    }
    return result.sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  }

  return { STATUSES, PROJECT_STATUSES, LEAD_STAGES, PRIORITIES, EDITORIAL_STAGES, CONTENT_TYPES, OPERATION, FINANCE, BANK_YIELD, recordKey: key, subjectData, anonymizeSubject,
    list, active, find, without, norm, iso, dateOf, shift, nowDay, asMonth, monthStart, euro, sum, isOpen, isClosedProject, status, overdue, uid, rowId,
    clientOf, forClient, getOwners, canRemove, editable, removeRecord, unlinkDeliverable, needsFullData, validateLinks, legacyBankYield, reclassifyBankYield,
    blank, migrateLegacy, encode, decode, clean, same, rebase, validateMergedOperations, financially, briefingStatus, trafficMetrics, projectProgress, projectStatus, agenda };
})();

if (typeof module === 'object') module.exports = BowDomain;
