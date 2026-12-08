// Importa o backup JSON do sistema anterior (Firebase v7/v8) para o Supabase.
// Idempotente: cada registro leva legacy_id e o upsert atualiza em vez de duplicar.
import { friendlyError, supabase } from '@/lib/supabase';

type Row = Record<string, unknown>;
type Collections = Record<string, Row[]>;
export interface ImportReport { table: string; before: number; after: number; sent: number }

const list = (value: unknown): Row[] => (Array.isArray(value) ? value : Object.values((value as Record<string, unknown>) || {})).filter((item): item is Row => Boolean(item) && typeof item === 'object');
const str = (value: unknown) => value == null || value === '' ? null : String(value).trim() || null;
const day = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
const time = (value: unknown) => typeof value === 'string' && /^\d{2}:\d{2}/.test(value) ? value.slice(0, 5) : null;
const num = (value: unknown) => { const parsed = Number(value); return value === '' || value == null || !Number.isFinite(parsed) ? null : parsed; };
const norm = (value: unknown) => String(value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

const STATUS: Record<string, string> = { pendente: 'pendente', planejado: 'pendente', 'em andamento': 'em_andamento', agendado: 'em_andamento', 'aguardando aprovacao': 'em_aprovacao', 'aguardando material': 'esperando_material', concluido: 'concluido', pausado: 'pausado', cancelado: 'cancelado' };
const status = (value: unknown) => STATUS[norm(value)] || 'pendente';
const priority = (value: unknown) => ({ baixa: 'baixa', alta: 'alta', urgente: 'urgente' } as Record<string, string>)[norm(value)] || 'normal';
const STAGES: Record<string, string> = { 'novo lead': 'novo', 'primeiro contato': 'primeiro_contato', 'reuniao agendada': 'reuniao', diagnostico: 'diagnostico', 'proposta enviada': 'proposta', negociacao: 'negociacao', 'contrato fechado': 'fechado', perdido: 'perdido' };

/** Aceita o backup v7, a exportação v8 ({operations, finance}) e exportações do Realtime Database. */
export function normalize(source: Row): Collections {
  let root = source;
  if (root.bow_studio_v8 && typeof root.bow_studio_v8 === 'object') root = ((root.bow_studio_v8 as Row).data as Row) || root;
  else if (root.bow_studio_v7 && typeof root.bow_studio_v7 === 'object') root = root.bow_studio_v7 as Row;
  if (root.operations || root.finance) {
    const operations = (root.operations || {}) as Row, finance = (root.finance || {}) as Row;
    const privateOf = (name: string) => new Map(list(finance[name]).map(item => [String(item.id), item]));
    const merge = (rows: Row[], extra: Map<string, Row>) => rows.map(row => ({ ...row, ...extra.get(String(row.id)) }));
    root = {
      ...Object.fromEntries(Object.entries(operations).map(([key, value]) => [key, list(value)])),
      ...Object.fromEntries(['incomes', 'expenses', 'cashEntries', 'partners'].map(key => [key, list(finance[key])])),
      clients: merge(list(operations.clients), privateOf('clientPrivate')),
      campaigns: merge(list(operations.campaigns), privateOf('campaignCosts')),
      leads: merge(list(operations.leads), privateOf('leadValues'))
    };
  }
  const collections: Collections = Object.fromEntries(['clients', 'services', 'projects', 'events', 'leads', 'campaigns', 'team', 'partners', 'incomes', 'expenses', 'cashEntries'].map(key => [key, list(root[key])]));
  // Sócios viram integrantes da equipe com o mesmo prefixo usado no sistema anterior.
  const teamIds = new Set(collections.team.map(person => String(person.id)));
  for (const partner of collections.partners) if (!teamIds.has(`p-${partner.id}`)) collections.team.push({ ...partner, id: `p-${partner.id}` });
  // Projetos que no v7 ficavam dentro do cliente.
  for (const client of collections.clients) {
    const project = client.project as Row | undefined;
    if (project && Object.keys(project).length && !collections.projects.some(item => String(item.id) === `legacy-${client.id}`)) {
      collections.projects.push({ ...project, id: `legacy-${client.id}`, clientId: client.id, name: project.name || client.name, deliverables: list(project.groups) });
    }
  }
  return collections;
}

export function validate(collections: Collections) {
  const problems: string[] = [];
  for (const [name, rows] of Object.entries(collections)) {
    const seen = new Set<string>();
    for (const row of rows) {
      if (row.id == null || row.id === '') problems.push(`${name}: registro sem ID`);
      else if (seen.has(String(row.id))) problems.push(`${name}: ID repetido ${row.id}`);
      seen.add(String(row.id));
    }
  }
  const total = Object.values(collections).reduce((sum, rows) => sum + rows.length, 0);
  if (!total) problems.push('O arquivo não tem registros do BØW Studio.');
  return { problems, total, counts: Object.fromEntries(Object.entries(collections).map(([name, rows]) => [name, rows.length])) };
}

async function count(table: string, orgId: string) {
  const { count: value } = await supabase.from(table).select('*', { count: 'exact', head: true }).eq('organization_id', orgId);
  return value || 0;
}
async function upsert(table: string, rows: Row[], conflict = 'organization_id,legacy_id') {
  for (let index = 0; index < rows.length; index += 200) {
    const { error } = await supabase.from(table).upsert(rows.slice(index, index + 200), { onConflict: conflict });
    if (error) throw new Error(`${table}: ${friendlyError(error)}`);
  }
}
async function idMap(table: string, orgId: string) {
  const { data, error } = await supabase.from(table).select('id, legacy_id').eq('organization_id', orgId).not('legacy_id', 'is', null);
  if (error) throw new Error(friendlyError(error));
  return new Map((data || []).map(row => [String(row.legacy_id), String(row.id)]));
}

/** Grava na ordem dos vínculos (equipe → clientes → projetos → demandas → finanças) e devolve a contagem antes e depois. */
export async function importLegacy(collections: Collections, orgId: string, withFinance: boolean, onProgress: (text: string) => void): Promise<ImportReport[]> {
  const tables = ['team_members', 'clients', 'projects', 'project_deliverables', 'tasks', 'events', 'leads', 'campaigns', ...(withFinance ? ['transactions'] : [])];
  const before = Object.fromEntries(await Promise.all(tables.map(async table => [table, await count(table, orgId)])));
  const sent: Record<string, number> = {};
  const base = { organization_id: orgId };

  onProgress('Equipe');
  const teamRows = collections.team.map(person => ({ ...base, legacy_id: String(person.id), name: str(person.name) || 'Sem nome', role_title: str(person.role), skills: str(person.skills), archived_at: person.archivedAt || null }));
  await upsert('team_members', teamRows); sent.team_members = teamRows.length;
  const team = await idMap('team_members', orgId);
  const owner = (row: Row) => { const ids = list(row.ownerIds).map(String); const first = ids[0] || (row.responsiblePartnerId ? `p-${row.responsiblePartnerId}` : ''); return team.get(String(first)) || null; };

  onProgress('Clientes');
  const clientRows = collections.clients.map(client => ({ ...base, legacy_id: String(client.id), name: str(client.name) || `Cliente ${client.id}`, category: norm(client.clientCategory) === 'projeto' ? 'projeto' : 'servico',
    status: (['ativo', 'pausado', 'encerrado'].includes(norm(client.status)) ? norm(client.status) : 'ativo'), services: String(client.service || '').split(',').map(item => item.trim()).filter(Boolean),
    start_date: day(client.startDate), email: str(client.email), phone: str(client.phone), notes: str(client.notes), archived_at: client.archivedAt || null }));
  await upsert('clients', clientRows); sent.clients = clientRows.length;
  const clients = await idMap('clients', orgId);
  const byName = new Map(collections.clients.map(client => [norm(client.name), clients.get(String(client.id))]));
  const clientOf = (row: Row) => (row.clientId != null && clients.get(String(row.clientId))) || byName.get(norm(row.client || row.clientName)) || null;
  if (withFinance) {
    const contracts = collections.clients.filter(client => client.value != null || client.cnpj || client.payment || client.contractPdfUrl).map(client => ({ ...base, client_id: clients.get(String(client.id)),
      contract_value: num(client.value), payment_method: str(client.payment), tax_id: str(client.cnpj), contact_name: str(client.contact), contract_url: str(client.contractPdfUrl) })).filter(row => row.client_id);
    if (contracts.length) { const { error } = await supabase.from('client_contracts').upsert(contracts, { onConflict: 'client_id' }); if (error) throw new Error(`client_contracts: ${friendlyError(error)}`); }
  }

  onProgress('Projetos');
  const projectRows = collections.projects.map(project => ({ ...base, legacy_id: String(project.id), client_id: clientOf(project), name: str(project.name) || `Projeto ${project.id}`, description: str(project.description || project.notes),
    category: str(project.category), status: status(project.status), priority: priority(project.priority), start_date: day(project.startDate), deadline: day(project.endDate), archived_at: project.archivedAt || null }))
    .map(row => row.deadline && row.start_date && row.deadline < row.start_date ? { ...row, deadline: row.start_date } : row);
  await upsert('projects', projectRows); sent.projects = projectRows.length;
  const projects = await idMap('projects', orgId);
  const deliverableRows = collections.projects.flatMap(project => list(project.deliverables).map((delivery, position) => ({ ...base, legacy_id: `${project.id}/${delivery.id}`, project_id: projects.get(String(project.id)), title: str(delivery.title) || 'Entregável', status: status(delivery.status), due_date: day(delivery.date), position }))).filter(row => row.project_id);
  await upsert('project_deliverables', deliverableRows); sent.project_deliverables = deliverableRows.length;
  const deliverables = await idMap('project_deliverables', orgId);

  onProgress('Demandas');
  const checklist = (value: unknown) => list(value).map(item => ({ id: String(item.id || crypto.randomUUID()), title: String(item.title || ''), done: Boolean(item.done) })).filter(item => item.title);
  const taskRows = [
    ...collections.services.map(service => {
      const editorial = service.editorial as Row | undefined;
      const projectId = service.projectId != null ? projects.get(String(service.projectId)) || null : null;
      const groupKey = service.deliverableId ?? service.projectGroupId;
      return { ...base, legacy_id: String(service.id), title: str(service.title) || 'Demanda', description: str(service.notes), category: str(service.category), status: status(service.status), priority: priority(service.priority),
        deadline: day(service.date), deadline_time: day(service.date) ? time(service.time) : null, client_id: clientOf(service), project_id: projectId, deliverable_id: projectId && groupKey != null ? deliverables.get(`${service.projectId}/${groupKey}`) || null : null,
        assigned_to: owner(service), checklist: checklist(service.checklist), reference_url: /^https?:\/\//.test(String(service.reference || '')) ? service.reference : null,
        editorial: editorial ? { type: editorial.type || service.contentType, stage: editorial.stage, copy: editorial.copy, scheduled_at: editorial.scheduledAt, published_at: editorial.publishedAt } : null,
        completed_at: status(service.status) === 'concluido' ? (service.completedAt || service.createdAt || new Date().toISOString()) : null, archived_at: service.archivedAt || null };
    }),
    ...collections.projects.flatMap(project => list(project.deliverables).flatMap(delivery => list(delivery.tasks).map(task => ({ ...base, legacy_id: `t:${project.id}/${delivery.id}/${task.id}`, title: str(task.title) || 'Tarefa',
      status: status(task.status), priority: 'normal', project_id: projects.get(String(project.id)) || null, deliverable_id: deliverables.get(`${project.id}/${delivery.id}`) || null, client_id: clientOf(project), checklist: list(task.subtasks).map(sub => ({ id: String(sub.id), title: String(sub.title || ''), done: status(sub.status) === 'concluido' })) }))))
  ];
  await upsert('tasks', taskRows); sent.tasks = taskRows.length;

  onProgress('Agenda, CRM e campanhas');
  const eventRows = collections.events.filter(event => day(event.date)).map(event => ({ ...base, legacy_id: String(event.id), title: str(event.title) || 'Reunião', event_date: day(event.date), event_time: time(event.time), client_id: clientOf(event), notes: str(event.notes) }));
  await upsert('events', eventRows); sent.events = eventRows.length;
  const leadRows = collections.leads.map(lead => ({ ...base, legacy_id: String(lead.id), company: str(lead.company) || 'Oportunidade', contact: str(lead.contact), service: str(lead.service), stage: STAGES[norm(lead.stage)] || 'novo',
    value: withFinance ? num(lead.value) : null, owner_id: lead.ownerId != null ? team.get(String(lead.ownerId)) || null : null, next_contact: day(lead.nextContact), next_time: time(lead.nextTime), notes: str(lead.notes), client_id: clientOf(lead), archived_at: lead.archivedAt || null }));
  await upsert('leads', leadRows); sent.leads = leadRows.length;
  const campaignRows = collections.campaigns.map(campaign => ({ ...base, legacy_id: String(campaign.id), name: str(campaign.name) || 'Campanha', client_id: clientOf(campaign), platform: str(campaign.platform), status: 'ativa',
    start_date: day(campaign.startDate), end_date: day(campaign.endDate), impressions: num(campaign.impressions), clicks: num(campaign.clicks), leads: num(campaign.leads), conversions: num(campaign.conversions) }));
  await upsert('campaigns', campaignRows); sent.campaigns = campaignRows.length;
  if (withFinance && campaignRows.length) {
    const campaignIds = await idMap('campaigns', orgId);
    const costs = collections.campaigns.filter(item => item.investment != null || item.budget != null).map(item => ({ ...base, campaign_id: campaignIds.get(String(item.id)), budget: num(item.budget), investment: num(item.investment) })).filter(row => row.campaign_id);
    if (costs.length) { const { error } = await supabase.from('campaign_costs').upsert(costs, { onConflict: 'campaign_id' }); if (error) throw new Error(`campaign_costs: ${friendlyError(error)}`); }
  }

  if (withFinance) {
    onProgress('Financeiro');
    const money = (row: Row, source: string, type: string, paid: boolean) => ({ ...base, legacy_source: source, legacy_id: String(row.id), description: str(row.description) || 'Lançamento', type, amount: Math.abs(num(row.value) || 0),
      category: str(row.category), status: paid ? 'paid' : 'pending', due_date: day(row.due || row.date), payment_date: paid ? day(row.paidAt || row.due || row.date) : null, method: str(row.method), invoice_ref: str(row.invoiceRef),
      client_id: clientOf(row), project_id: row.projectId != null ? projects.get(String(row.projectId)) || null : null, partner_id: row.partnerId != null ? team.get(`p-${row.partnerId}`) || null : null });
    const rows = [
      ...collections.incomes.map(row => money(row, 'incomes', 'income', row.status === 'Recebido')),
      ...collections.expenses.map(row => money(row, 'expenses', 'expense', row.status === 'Pago')),
      ...collections.cashEntries.map(row => money(row, 'cashEntries', row.type === 'out' ? 'transfer_out' : 'transfer_in', true))
    ].map(row => row.status === 'paid' && !row.payment_date ? { ...row, payment_date: row.due_date || new Date().toISOString().slice(0, 10) } : row);
    await upsert('transactions', rows, 'organization_id,legacy_source,legacy_id'); sent.transactions = rows.length;
  }

  onProgress('Conferindo');
  return Promise.all(tables.map(async table => ({ table, before: before[table], after: await count(table, orgId), sent: sent[table] || 0 })));
}
