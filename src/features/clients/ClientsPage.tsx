import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleSlash, FileText, FolderKanban, ListTodo, Mail, MessageCircle, Plus, Repeat, Search, Target, Users } from 'lucide-react';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useRecords } from '@/hooks/useRecords';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/ui/Feedback';
import { Avatar, PageHeader } from '@/components/ui/Layout';
import { Badge } from '@/components/ui/StatusBadge';
import { contractState, isOpenStatus } from '@/utils/domain';
import { cn, money } from '@/utils/format';
import { CONTRACT } from '@/utils/labels';
import type { Client, Project, Task, LandingPage } from '@/types';
import { ClientForm } from '@/features/clients/ClientForm';
import { CLIENT_STATUS, CLIENT_TYPE, whatsapp } from '@/features/clients/meta';
import { useServiceCatalog } from '@/features/clients/useServiceCatalog';
import { ServiceTags } from '@/features/clients/ServiceTags';
import { useContracts } from '@/features/clients/useContracts';

type Tab = 'todos' | 'servico' | 'projeto' | 'encerrados';

/** Clientes separados em recorrentes, de projeto pontual e encerrados. Cada cartão abre a página do cliente. */
export default function ClientsPage() {
  const { can } = useCurrentOrg();
  const clients = useRecords<Client>('clients', { order: { column: 'name', ascending: true } });
  const projects = useRecords<Project>('projects', { select: 'id, client_id, status, organization_id, created_at, archived_at' });
  const tasks = useRecords<Task>('tasks', { select: 'id, client_id, status, archived_at, organization_id, created_at' });
  const pages = useRecords<LandingPage>('landing_pages', { enabled: can.view('landing'), select: 'id, name, client_id, project_id, organization_id, created_at' });
  const byClient = useMemo(() => {
    const owners = new Map(projects.rows.map(row => [row.id, row.client_id]));
    const result = new Map<string, string[]>();
    if (can.view('landing')) for (const page of pages.rows) {
      const id = page.client_id || owners.get(page.project_id || '') || '';
      const names = result.get(id) || [];
      names.push(page.name);
      result.set(id, names);
    }
    return result;
  }, [pages.rows, projects.rows, can]);
  const contracts = useContracts();
  const [tab, setTab] = useState<Tab>('todos');
  const [service, setService] = useState('');
  const { catalog, meta } = useServiceCatalog();
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);

  const counts = useMemo(() => {
    const result = new Map<string, { projects: number; tasks: number }>();
    const get = (id: string) => result.get(id) || (result.set(id, { projects: 0, tasks: 0 }), result.get(id)!);
    for (const project of projects.rows) if (project.client_id && isOpenStatus(project.status)) get(project.client_id).projects++;
    for (const task of tasks.rows) if (task.client_id && isOpenStatus(task.status)) get(task.client_id).tasks++;
    return result;
  }, [projects.rows, tasks.rows]);

  const groups = useMemo(() => {
    const text = query.trim().toLowerCase();
    const found = clients.rows.filter(row => (!text || `${row.name} ${row.company || ''} ${row.services.join(' ')} ${byClient.get(row.id)?.join(' ') || ''}`.toLowerCase().includes(text))
      && (!service || row.services.some(item => meta(item).label === service) || (byClient.has(row.id) && meta('Landing Page').label === service)));
    return {
      todos: found.filter(row => row.status !== 'encerrado'),
      servico: found.filter(row => row.status !== 'encerrado' && row.category !== 'projeto'),
      projeto: found.filter(row => row.status !== 'encerrado' && row.category === 'projeto'),
      encerrados: found.filter(row => row.status === 'encerrado')
    };
  }, [clients.rows, query, service, meta, byClient]);
  const list = groups[tab];
  const monthly = groups.servico.filter(row => row.status === 'ativo').reduce((sum, row) => sum + (Number(contracts[row.id]?.contract_value) || 0), 0);

  const TABS: Array<{ value: Tab; label: string; icon: typeof Repeat }> = [
    { value: 'todos', label: 'Todos', icon: Users },
    { value: 'servico', label: 'Recorrentes (mensais)', icon: Repeat },
    { value: 'projeto', label: 'Projetos', icon: Target },
    { value: 'encerrados', label: 'Encerrados', icon: CircleSlash }
  ];

  return (
    <>
      <PageHeader title="Clientes" description="Clientes recorrentes (mensalidade) separados dos clientes de projeto pontual."
        actions={can.editClients && <Button variant="primary" icon={<Plus size={17} />} onClick={() => setCreating(true)}>Novo cliente</Button>} />
      {clients.error && <div className="mb-4"><ErrorBanner message={clients.error} onRetry={clients.reload} /></div>}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Tipo de cliente" className="inline-flex flex-wrap gap-1.5">
          {TABS.map(item => (
            <button key={item.value} type="button" aria-pressed={tab === item.value} onClick={() => setTab(item.value)} className="pill gap-2">
              <item.icon size={15} aria-hidden />{item.label}<span className="rounded-full bg-[var(--surface-2)] px-2 text-[12px] tabular-nums">{groups[item.value].length}</span>
            </button>
          ))}
        </div>
        <label className="relative block w-full sm:max-w-xs">
          <span className="sr-only">Buscar cliente</span>
          <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-[var(--muted)]" aria-hidden />
          <input className="control pl-9" placeholder="Buscar cliente ou serviço" value={query} onChange={event => setQuery(event.target.value)} />
        </label>
      </div>
      <div role="group" aria-label="Filtrar por serviço" className="mb-4 flex flex-wrap gap-1.5">
        <button type="button" aria-pressed={!service} onClick={() => setService('')} className="pill !min-h-8 !px-3 text-[12.5px]">Todos os serviços</button>
        {catalog.map(item => <button key={item.label} type="button" aria-pressed={service === item.label} onClick={() => setService(service === item.label ? '' : item.label)} className={`badge tone-${item.tone} !min-h-8 !px-3 !text-[12.5px] ${service === item.label ? 'shadow-[inset_0_0_0_1.5px_var(--tone-fg)]' : 'opacity-75 hover:opacity-100'}`}><item.icon size={13} aria-hidden />{item.label}</button>)}
      </div>
      {(tab === 'servico' || tab === 'todos') && can.finance && monthly > 0 && <p className="mb-3 text-[13px] text-[var(--muted)]">Mensalidades dos recorrentes ativos: <strong className="text-[var(--income)]">{money(monthly)}</strong></p>}

      {can.view('landing') && pages.error && <ErrorBanner message={pages.error} onRetry={pages.reload} />}
      {!projects.loading && !pages.loading && (tab === 'todos' || tab === 'projeto') && byClient.has('') && (
        <div className="panel mb-4 grid gap-2">
          <strong>Landing pages sem cliente</strong>
          <p className="break-words">{byClient.get('')?.join(' · ')}</p>
          <Link to="/landing-pages">{can.edit('landing') ? 'Editar e vincular em Landing Pages' : 'Ver landing pages'}</Link>
        </div>
      )}
      {clients.loading ? <Skeleton rows={4} /> : !list.length ? (
        <div className="panel"><EmptyState title={query ? 'Nada encontrado' : tab === 'encerrados' ? 'Nenhum cliente encerrado' : tab === 'todos' ? 'Nenhum cliente cadastrado' : `Nenhum cliente ${tab === 'servico' ? 'recorrente' : 'de projeto'}`}
          text={query || service ? 'Ajuste a busca ou o filtro de serviço.' : undefined}
          action={!query && tab !== 'encerrados' && can.editClients ? <Button variant="primary" icon={<Plus size={17} />} onClick={() => setCreating(true)}>Cadastrar cliente</Button> : undefined} /></div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map(client => {
            const status = CLIENT_STATUS[client.status] || CLIENT_STATUS.ativo;
            const contract = contracts[client.id];
            const state = CONTRACT[contractState(contract)];
            const count = counts.get(client.id) || { projects: 0, tasks: 0 };
            const type = CLIENT_TYPE[client.category] || CLIENT_TYPE.servico;
            return (
              <li key={client.id} className="panel animate-rise relative grid content-start gap-4 !p-4 transition-colors hover:border-[var(--line-strong)]">
                <div className="flex items-start gap-3">
                  <Avatar square name={client.name} src={client.logo_url} size={52} />
                  <div className="min-w-0 flex-1">
                    {/* O link cobre o cartão inteiro (::after); as ações ficam acima dele. */}
                    <Link to={`/clientes/${client.id}`} className="block truncate font-display text-[17px] font-medium text-[var(--ink)] no-underline after:absolute after:inset-0 after:rounded-[24px] after:content-['']">{client.name}</Link>
                    <small className="flex min-w-0 items-center gap-1 text-[var(--muted)]"><type.icon size={12} className="shrink-0" aria-hidden /><span className="truncate">{type.label}{client.company ? ` · ${client.company}` : ''}</span></small>
                  </div>
                  <Badge tone={status.tone}><status.icon size={13} aria-hidden />{status.label}</Badge>
                </div>
                <ServiceTags services={client.services} />
                {byClient.has(client.id) && <Link to="/landing-pages" className="relative z-10 min-w-0 truncate text-[13px] font-bold text-[var(--accent)]" title={byClient.get(client.id)?.join(' · ')}>LP · {byClient.get(client.id)?.join(' · ')}</Link>}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-[var(--muted)]">
                  <span className="inline-flex items-center gap-1.5"><FolderKanban size={14} aria-hidden />{count.projects} {count.projects === 1 ? 'projeto' : 'projetos'}</span>
                  <span className="inline-flex items-center gap-1.5"><ListTodo size={14} aria-hidden />{count.tasks} {count.tasks === 1 ? 'demanda aberta' : 'demandas abertas'}</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-3">
                  <span className="flex flex-wrap items-center gap-2">
                    {can.finance && <Badge tone={state.tone}><FileText size={12} aria-hidden />{state.label}</Badge>}
                    {can.finance && contract?.contract_value != null && <strong className={cn('text-[13px] tabular-nums', 'text-[var(--income)]')}>{money(contract.contract_value)}{client.category !== 'projeto' && <small className="font-normal text-[var(--muted)]">/mês</small>}</strong>}
                  </span>
                  <span className="relative z-10 flex gap-1">
                    {client.phone && <a className="btn btn-ghost btn-icon" href={whatsapp(client.phone)} target="_blank" rel="noopener" aria-label={`WhatsApp de ${client.name}`} title="WhatsApp"><MessageCircle size={16} /></a>}
                    {client.email && <a className="btn btn-ghost btn-icon" href={`mailto:${client.email}`} aria-label={`E-mail de ${client.name}`} title="E-mail"><Mail size={16} /></a>}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {creating && <ClientForm defaultCategory={tab === 'projeto' ? 'projeto' : 'servico'} onClose={() => setCreating(false)} />}
    </>
  );
}
