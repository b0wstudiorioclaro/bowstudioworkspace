import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, CalendarDays, Check, ChevronRight, Circle, Copy, ExternalLink, FileSignature, FolderKanban, Link2Off, Pencil, PenLine, Plus, RefreshCw, Send, Trash2, TriangleAlert, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/Confirm';
import { Dialog } from '@/components/ui/Dialog';
import { TextField } from '@/components/ui/Field';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/ui/Feedback';
import { PageHeader, Panel, Segmented } from '@/components/ui/Layout';
import { Badge } from '@/components/ui/StatusBadge';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { serviceMeta } from '@/features/clients/meta';
import { useContracts } from '@/features/clients/useContracts';
import { SERVICE_OF_CATEGORY } from '@/features/projects/categories';
import { emitChange, useRecords } from '@/hooks/useRecords';
import { appUrl, friendlyError, isLocalMode, supabase } from '@/lib/supabase';
import { openFileUrl } from '@/services/media';
import { contractStage, contractState, today } from '@/utils/domain';
import { date, dateTime, money } from '@/utils/format';
import { CONTRACT } from '@/utils/labels';
import type { Client, Contract, ContractAction, Project } from '@/types';
import { ContractDocument } from './ContractDocument';
import { ContractForm } from './ContractForm';
import { buildContract, pendingFields, pendingNames } from './templates';
import { usePartners } from './usePartners';

const stages = { ...CONTRACT, rascunho: { label: 'Rascunho', tone: 'neutral' }, enviado: { label: 'Esperando o cliente', tone: 'amber' }, expirado: { label: 'Link expirado', tone: 'red' } };
const events = { send: 'Link gerado', view: 'Contrato aberto pelo link', revoke: 'Link revogado', register: 'Assinatura externa registrada', sign: 'Assinatura recebida', close: 'Contrato encerrado', onboard: 'Cadastro atualizado' };
const actions = { send: 'Enviar para assinatura', revoke: 'Revogar link', register: 'Registrar assinatura externa', close: 'Encerrar contrato' };
const filters = { todos: 'Todos', pendente: 'Rascunhos', enviado: 'Esperando o cliente', assinado: 'Assinados', encerrado: 'Encerrados' };

function ContractBadge({ row }: { row: Contract }) {
  const stage = stages[contractStage(row)];
  return <Badge tone={stage.tone}><Circle size={8} fill="currentColor" />{stage.label}</Badge>;
}

/** Serviço do contrato com o mesmo ícone e a mesma cor do cadastro de clientes. */
function serviceIcon(row: Contract) {
  return row.service ? serviceMeta(SERVICE_OF_CATEGORY[row.service] || row.service) : { icon: FileSignature, tone: '' };
}

function Notice({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-[var(--tone-amber-bg)] px-4 py-3">
    <TriangleAlert size={18} className="shrink-0 text-[var(--amber)]" aria-hidden /><p className="min-w-0 flex-[1_1_220px]">{children}</p>{action}
  </div>;
}

/** Avisa quando falta assinatura de sócio e leva quem é sócio direto para o perfil. */
function PartnerNotice({ partners }: { partners: ReturnType<typeof usePartners> }) {
  if (partners.loading) return null;
  if (partners.error) return <Notice>{partners.error}</Notice>;
  const mine = partners.isPartner && !partners.mine?.signature;
  if (partners.signed >= partners.owners) return null;
  return <Notice action={mine && <Link className="btn" to="/perfil"><PenLine size={15} />Deixar minha assinatura pronta</Link>}>
    <strong>{partners.signed} de {partners.owners} sócios com assinatura pronta.</strong> {mine ? 'Falta a sua. Ela entra sozinha nos próximos contratos.' : 'Cada sócio deixa a sua no próprio perfil.'}
  </Notice>;
}

function ContractList({ clients }: { clients: Client[] }) {
  const records = useRecords<Contract>('contracts', { select: 'id,organization_id,created_at,updated_at,title,client_name,client_id,service,kind,contract_value,payment_method,contract_status,expires_at,link_until,signed_at', order: { column: 'updated_at' } });
  const previous = useContracts();
  const partners = usePartners();
  const notify = useToast();
  const openPrevious = async (path: string) => {
    try {
      const url = await openFileUrl(path);
      const link = document.createElement('a');
      link.href = url; link.rel = 'noopener noreferrer'; link.target = '_blank';
      link.download = path.split('/').pop() || 'contrato';
      link.click();
      if (url.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) { notify(friendlyError(reason), { error: true }); }
  };
  const navigate = useNavigate();
  const { can } = useCurrentOrg();
  const [params, setParams] = useSearchParams();
  const clientId = params.get('cliente');
  const [draft, setDraft] = useState<Partial<Contract>>();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<keyof typeof filters>('todos');
  const matches = (text: string) => text.toLowerCase().includes(query.trim().toLowerCase());
  const rows = records.rows.filter(row => (!clientId || row.client_id === clientId) && matches(row.title + ' ' + row.client_name));
  const filtered = rows.filter(row => filter === 'todos' || filter === row.contract_status);
  // Só o que ainda não virou documento aqui, ou que tem um arquivo guardado no cadastro.
  const originals = clients.filter(client => previous[client.id] && (previous[client.id].contract_file_path || previous[client.id].contract_url || !records.rows.some(row => row.client_id === client.id)) && (!clientId || clientId === client.id) && matches(client.name));
  const start = (client?: Client) => {
    const old = client && previous[client.id];
    setDraft(client ? { client_id: client.id, client_name: client.company || client.name, contract_value: old?.contract_value ?? undefined,
      payment_method: old?.payment_method || '', expires_at: old?.expires_at, details: { tax_id: old?.tax_id || undefined, representative: old?.contact_name || undefined } } : {});
  };
  const save = async (values: Partial<Contract>) => {
    const created = await records.insert(values);
    navigate('/contratos/' + created.id);
  };
  return <>
    <PageHeader title="Contratos" description="Escolha o serviço, preencha os dados e envie o link. Quando o cliente assina, ele entra em Clientes e, se for projeto, em Projetos."
      actions={can.editFinance && <Button variant="primary" icon={<Plus size={18} />} onClick={() => start(clients.find(c => c.id === clientId))}>Novo contrato</Button>} />
    <PartnerNotice partners={partners} />
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <Segmented value={filter} label="Situação do contrato" onChange={setFilter}
        options={(Object.keys(filters) as (keyof typeof filters)[]).map(value => ({
          value, label: filters[value] + ' · ' + rows.filter(r => value === 'todos' || r.contract_status === value).length
        }))} />
      <TextField type="search" label="Buscar contratos" className="w-full sm:w-64" placeholder="Título ou cliente" value={query} onChange={event => setQuery(event.target.value)} />
    </div>
    {clientId && <Button className="mb-4" icon={<ArrowLeft size={15} />} onClick={() => setParams({})}>Todos os clientes</Button>}
    {records.error ? <ErrorBanner message={records.error} onRetry={records.reload} /> : records.loading ? <Skeleton /> : filtered.length === 0
      ? <Panel><EmptyState icon={FileSignature} title={query || filter !== 'todos' ? 'Nenhum contrato encontrado' : 'Nenhum documento criado'}
          text={query || filter !== 'todos' ? 'Tente outro título, cliente ou situação.' : 'Clique em Novo contrato e escolha o serviço. O texto já vem pronto para completar.'} /></Panel>
      : <div className="studio-cards">
        {filtered.map(row => { const { icon: Icon, tone } = serviceIcon(row); return <Link key={row.id} className="panel studio-card animate-rise grid gap-4" to={'/contratos/' + row.id}>
          <div className="flex items-center justify-between gap-2"><span className={tone ? 'contract-service-icon tone-' + tone : 'studio-glyph'}><Icon size={21} /></span><ContractBadge row={row} /></div>
          <div><h2>{row.title}</h2><p className="mt-1 text-muted">{row.client_name}</p></div>
          <div className="contract-value"><span className="text-xs font-bold text-muted">{row.kind === 'servico' ? 'Valor mensal' : 'Valor total'}</span><strong>{money(row.contract_value)}</strong>
            {row.payment_method && <p className="line-clamp-2 text-sm">{row.payment_method}</p>}</div>
          <div className="flex items-center gap-2 text-[13px] text-muted"><CalendarDays size={15} />
            {row.signed_at ? 'Assinado em ' + date(row.signed_at) : row.contract_status === 'enviado' ? 'Link até ' + date(row.link_until) : 'Atualizado em ' + date(row.updated_at)}
            <ArrowUpRight className="ml-auto text-accent" size={18} /></div>
        </Link>; })}
      </div>}
    {originals.length > 0 && filter === 'todos' && <Panel className="mt-6"><details>
      <summary className="min-h-10 cursor-pointer font-bold">Clientes sem contrato feito aqui · {originals.length}</summary>
      <p className="my-3 text-muted">Use os dados de cobrança do cadastro para começar um contrato.</p>
      {originals.map(client => {
        const old = previous[client.id];
        const state = CONTRACT[contractState(old)];
        return <div key={client.id} className="flex flex-wrap items-center gap-3 border-t border-line py-3">
          <div className="mr-auto min-w-0 [overflow-wrap:anywhere]">
            {can.view('clientes') ? <Link to={'/clientes/' + client.id} className="font-bold">{client.name}</Link> : <strong>{client.name}</strong>}
            {old.contract_value != null && <p className="text-muted">{money(old.contract_value)}</p>}
          </div>
          <Badge tone={state.tone}>{state.label}</Badge>
          {old.contract_file_path && <Button icon={<ExternalLink size={14} />} onClick={() => void openPrevious(old.contract_file_path!)}>Arquivo salvo</Button>}
          {old.contract_url && /^https?:\/\//i.test(old.contract_url) && <a className="btn" href={old.contract_url} target="_blank" rel="noopener noreferrer">Abrir original <ExternalLink size={14} /></a>}
          {can.editFinance && <Button icon={<Plus size={16} />} onClick={() => start(client)}>Criar contrato</Button>}
        </div>;
      })}
    </details></Panel>}
    {draft && <ContractForm initial={draft} clients={clients} previous={previous} partners={partners.people} close={() => setDraft(undefined)} save={save} />}
  </>;
}

function Share({ url, close }: { url: string; close: () => void }) {
  const [message, setMessage] = useState('');
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setMessage('Link copiado.'); }
    catch { setMessage('Selecione e copie o link acima.'); }
  };
  return <Dialog open title="Link de assinatura" onClose={close}>
    <div className="grid gap-4">
      <p>{isLocalMode ? 'Modo local. A assinatura funciona somente neste navegador e perfil. Use o modo equipe para enviar a outro dispositivo.'
        : 'Envie o link apenas ao signatário. Quem tiver o link poderá ver e assinar este contrato uma vez.'}</p>
      <TextField label="Endereço para assinatura" readOnly value={url} onFocus={e => e.target.select()} />
      <div className="flex flex-wrap gap-2">
        <a className="btn btn-primary" href={url} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} />{isLocalMode ? 'Assinar neste navegador' : 'Abrir contrato'}</a>
        <Button icon={<Copy size={16} />} onClick={() => void copy()}>Copiar link</Button>
      </div>
      {message && <p role="status">{message}</p>}
    </div>
  </Dialog>;
}

function ContractDetail({ id, clients }: { id: string; clients: Client[] }) {
  const { can } = useCurrentOrg();
  const records = useRecords<Contract>('contracts', { match: { id } });
  const partners = usePartners();
  const previous = useContracts();
  const projects = useRecords<Project>('projects', { select: 'id,name' });
  const navigate = useNavigate();
  const notify = useToast();
  const confirm = useConfirm();
  const [edit, setEdit] = useState<Contract>();
  const [url, setUrl] = useState('');
  const [register, setRegister] = useState(false);
  const [signedOn, setSignedOn] = useState(today());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const item = records.rows[0];
  const back = <Link to="/contratos" className="mb-3 inline-flex min-h-10 items-center gap-2 font-bold"><ArrowLeft size={16} />Contratos</Link>;
  if (records.loading) return <Skeleton />;
  if (records.error || !item) return <>{back}<ErrorBanner message={records.error || 'Contrato indisponível.'} onRetry={records.reload} /></>;
  const draft = item.contract_status === 'pendente';
  const sent = item.contract_status === 'enviado';
  const update = async (values: Partial<Contract>) => {
    if (!edit) return;
    await records.update(id, values, edit.updated_at);
    await records.reload(); setEdit(undefined); notify('Rascunho atualizado');
  };
  const perform = async (command: ContractAction) => {
    if (command === 'revoke' && !await confirm({ title: 'Revogar link?', message: 'O link deixará de funcionar e o contrato voltará para rascunho.', confirm: 'Revogar link' })) return;
    if (command === 'close' && !await confirm({ title: 'Encerrar contrato?', message: 'A assinatura e o documento continuarão disponíveis para consulta.', confirm: 'Encerrar' })) return;
    // Renovar ou reabrir um link ativo não muda a versão; a conferência é só no primeiro envio.
    const warnings = command === 'send' && draft ? [
      pending.length > 0 && 'há campos em branco no texto (' + pendingNames(item.body) + ')',
      partners.signed < partners.owners && 'só ' + partners.signed + ' de ' + partners.owners + ' sócios têm assinatura pronta no perfil'
    ].filter(Boolean) : [];
    if (warnings.length && !await confirm({ title: 'Enviar mesmo assim?', message: 'Antes de enviar: ' + warnings.join(' e ') + '. Depois do envio, esta versão fica bloqueada.', confirm: 'Enviar mesmo assim' })) return;
    setBusy(true); setError('');
    try {
      const { data, error: failure } = await supabase.rpc('manage_contract', {
        contract_id: id, command, expected_at: item.updated_at, signed_on: command === 'register' ? signedOn : null
      });
      if (failure) throw failure;
      setUrl(command === 'send' && data ? appUrl() + '#/assinar/' + data : '');
      setRegister(false);
      for (const table of ['contracts', 'clients', 'client_contracts', 'projects', 'project_deliverables']) emitChange(table);
      if (command === 'onboard') notify('Cadastro concluído');
    } catch (reason) { setError(friendlyError(reason)); }
    finally { await records.reload(); setBusy(false); }
  };
  const remove = async () => {
    if (!await confirm({ title: 'Excluir contrato?', message: 'O documento “' + item.title + '”, seu original, link e histórico de assinatura serão excluídos. O cliente e suas cobranças serão mantidos.' })) return;
    try { await records.remove(id); navigate('/contratos', { replace: true }); notify('Contrato excluído'); }
    catch (reason) { setError(friendlyError(reason)); }
  };
  const expired = contractStage(item) === 'expirado';
  const pending = pendingFields(item.body);
  // Sócio que completou o perfil depois: o rascunho do modelo pode receber os dados novos.
  const fresh = draft && item.service && !item.details.custom_text && !partners.loading && partners.people.length > 0
    ? buildContract({ service: item.service, kind: item.kind ?? 'projeto', details: item.details, client_name: item.client_name, company_name: item.company_name,
      contract_value: item.contract_value, payment_method: item.payment_method, partners: partners.people }).trim() : item.body;
  const refresh = async () => {
    setBusy(true); setError('');
    try { await records.update(id, { body: fresh }, item.updated_at); notify('Texto atualizado'); }
    catch (reason) { setError(friendlyError(reason)); }
    finally { await records.reload(); setBusy(false); }
  };
  const signed = ['assinado', 'encerrado'].includes(item.contract_status);
  const registered = !!item.client_id && (item.kind !== 'projeto' || !!item.project_id);
  const progress = signed ? registered ? 4 : 3 : sent ? 2 : draft ? 0 : 1;
  const steps = ['Rascunho', 'Enviado', 'Cliente assinou', item.kind === 'projeto' ? 'Cliente e projeto' : 'Cliente cadastrado'];
  const account = clients.find(client => client.id === item.client_id);
  const project = projects.rows.find(row => row.id === item.project_id);
  return <>
    {back}
    <PageHeader title="Detalhes do contrato" actions={can.editFinance && <>
      {draft && <Button icon={<Pencil size={15} />} onClick={() => setEdit(item)}>Editar</Button>}
      <Button variant="ghost" iconOnly label="Excluir contrato" icon={<Trash2 size={17} />} onClick={() => void remove()} />
    </>} />
    <ol className="contract-steps" aria-label="Andamento do contrato">{steps.map((label, index) => {
      const state = index < progress ? 'done' : index === progress ? 'now' : 'next';
      return <li key={label} data-state={state} aria-current={state === 'now' ? 'step' : undefined}><span>{state === 'done' ? <Check size={14} /> : index + 1}</span>{label}{state === 'done' && <span className="sr-only !bg-transparent">, concluído</span>}</li>;
    })}</ol>
    {draft && can.editFinance && <PartnerNotice partners={partners} />}
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <ContractDocument doc={item} />
      <div className="grid min-w-0 gap-4">
        <Panel className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><strong>Situação</strong><ContractBadge row={item} /></div>
          {error && !register && <ErrorBanner message={error} />}
          {draft && <p className="text-muted">Confira o texto. Ao enviar, as assinaturas dos sócios entram no contrato e esta versão fica bloqueada para edição.</p>}
          {draft && fresh !== item.body && can.editFinance && <Button icon={<RefreshCw size={15} />} disabled={busy} onClick={() => void refresh()}>Atualizar dados dos sócios</Button>}
          {draft && pending.length > 0 && <p className="rounded-2xl bg-[var(--tone-amber-bg)] px-4 py-3 text-[13px]"><strong>Falta preencher:</strong> {pendingNames(item.body)}.</p>}
          {signed && !registered && can.editFinance && <><p className="text-muted">O contrato está assinado, mas o cadastro ainda não foi feito.</p>
            <Button variant="primary" icon={<UserRound size={16} />} loading={busy} onClick={() => void perform('onboard')}>{item.kind === 'projeto' ? 'Criar cliente e projeto' : 'Cadastrar cliente'}</Button></>}
          {sent && <p className="text-muted">{expired ? 'O prazo de assinatura terminou.' : 'Link disponível até ' + dateTime(item.link_until) + '.'}</p>}
          {can.editFinance && <>
            {(sent || draft) && <Button variant="primary" icon={<Send size={16} />} loading={busy} onClick={() => void perform('send')}>
              {draft ? actions.send : expired ? 'Renovar link' : 'Ver link de assinatura'}</Button>}
            {sent && <Button icon={<Link2Off size={16} />} disabled={busy} onClick={() => void perform('revoke')}>{actions.revoke}</Button>}
            {draft && item.attachment_name && <Button onClick={() => { setError(''); setRegister(true); }}>{actions.register}</Button>}
            {item.contract_status === 'assinado' && <Button disabled={busy} onClick={() => void perform('close')}>{actions.close}</Button>}
          </>}
          {(item.client_id || item.project_id) && <div className="border-t border-line pt-2">
            {item.client_id && can.view('clientes') && <Link className="flex min-h-11 items-center gap-2.5" to={'/clientes/' + item.client_id}><UserRound size={16} className="shrink-0 text-accent" /><span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{account?.name ?? 'Cadastro do cliente'}</span><ChevronRight size={16} /></Link>}
            {item.project_id && can.view('demandas') && <Link className="flex min-h-11 items-center gap-2.5" to={'/projetos?projeto=' + item.project_id}><FolderKanban size={16} className="shrink-0 text-accent" /><span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{project?.name ?? 'Projeto'}</span><ChevronRight size={16} /></Link>}
          </div>}
        </Panel>
        <Panel title="Linha do tempo">
          <ol className="contract-timeline">{[{ kind: 'create' as const, at: item.created_at }, ...item.history].map((entry, index) =>
            <li key={index}><span><Check size={13} /></span><div>{entry.kind === 'create' ? 'Rascunho criado' : events[entry.kind]}
              <time className="block text-[13px] text-muted" dateTime={entry.at}>{dateTime(entry.at)}</time></div></li>)}</ol>
        </Panel>
      </div>
    </div>
    {can.editFinance && edit && <ContractForm initial={edit} clients={clients} previous={previous} partners={partners.people} close={() => setEdit(undefined)} save={update} />}
    {can.editFinance && url && sent && <Share url={url} close={() => setUrl('')} />}
    {can.editFinance && register && <Dialog open title={actions.register} onClose={() => setRegister(false)}
      footer={<Button variant="primary" loading={busy} disabled={!signedOn} onClick={() => void perform('register')}>Confirmar registro</Button>}>
      <div className="grid gap-3">
        <p>Confirme que o original anexado já está assinado. Após o registro, o documento ficará bloqueado.</p>
        <TextField type="date" label="Data da assinatura" max={today()} required value={signedOn} onChange={e => setSignedOn(e.target.value)} />
        {error && <ErrorBanner message={error} />}
      </div>
    </Dialog>}
  </>;
}

function ContractsWorkspace() {
  const { id } = useParams();
  const clients = useRecords<Client>('clients', { order: { column: 'name', ascending: true }, includeArchived: true });
  return id ? <ContractDetail key={id} id={id} clients={clients.rows} /> : <ContractList clients={clients.rows} />;
}

export default function ContractsPage() {
  const { orgId } = useCurrentOrg();
  return <ContractsWorkspace key={orgId} />;
}
