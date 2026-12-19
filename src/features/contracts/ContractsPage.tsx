import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, CalendarDays, Check, ChevronRight, Circle, Copy, ExternalLink, FileSignature, Link2Off, Pencil, Plus, Send, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/Confirm';
import { Dialog } from '@/components/ui/Dialog';
import { TextField } from '@/components/ui/Field';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/ui/Feedback';
import { PageHeader, Panel, Segmented } from '@/components/ui/Layout';
import { Badge } from '@/components/ui/StatusBadge';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { useContracts } from '@/features/clients/useContracts';
import { emitChange, useRecords } from '@/hooks/useRecords';
import { appUrl, friendlyError, isLocalMode, supabase } from '@/lib/supabase';
import { openFileUrl } from '@/services/media';
import { contractStage, contractState, today } from '@/utils/domain';
import { date, dateTime, money } from '@/utils/format';
import { CONTRACT } from '@/utils/labels';
import type { Client, Contract, ContractAction } from '@/types';
import { ContractDocument } from './ContractDocument';
import { ContractForm } from './ContractForm';

const stages = { ...CONTRACT, rascunho: { label: 'Rascunho', tone: 'neutral' }, expirado: { label: 'Link expirado', tone: 'red' } };
const events = { send: 'Link gerado', view: 'Contrato aberto pelo link', revoke: 'Link revogado', register: 'Assinatura externa registrada', sign: 'Assinatura recebida', close: 'Contrato encerrado' };
const actions = { send: 'Enviar para assinatura', revoke: 'Revogar link', register: 'Registrar assinatura externa', close: 'Encerrar contrato' };
const filters = { todos: 'Todos', pendente: 'Rascunhos', enviado: 'Para assinar', assinado: 'Assinados', encerrado: 'Encerrados' };

function ContractBadge({ row }: { row: Contract }) {
  const stage = stages[contractStage(row)];
  return <Badge tone={stage.tone}><Circle size={8} fill="currentColor" />{stage.label}</Badge>;
}

function ContractList({ clients }: { clients: Client[] }) {
  const records = useRecords<Contract>('contracts', { select: 'id,organization_id,created_at,updated_at,title,client_name,client_id,contract_value,payment_method,contract_status,expires_at,link_until,signed_at', order: { column: 'updated_at' } });
  const previous = useContracts();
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
  const originals = clients.filter(client => previous[client.id] && (!clientId || clientId === client.id) && matches(client.name));
  const start = (client?: Client) => {
    const old = client && previous[client.id];
    setDraft(client ? { client_id: client.id, client_name: client.company || client.name, contract_value: old?.contract_value ?? undefined,
      payment_method: old?.payment_method || '', expires_at: old?.expires_at } : {});
  };
  const save = async (values: Partial<Contract>) => {
    const created = await records.insert(values);
    navigate('/contratos/' + created.id);
  };
  return <>
    <PageHeader title="Contratos" description="Acompanhe os documentos de cada cliente, do rascunho à assinatura."
      actions={can.editFinance && <Button variant="primary" icon={<Plus size={18} />} onClick={() => start(clients.find(c => c.id === clientId))}>Novo contrato</Button>} />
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
          text={query || filter !== 'todos' ? 'Tente outro título, cliente ou situação.' : 'Crie um contrato com o texto do acordo ou guarde um PDF ou DOCX original.'} /></Panel>
      : <div className="studio-cards">
        {filtered.map(row => <Link key={row.id} className="panel studio-card animate-rise grid gap-4" to={'/contratos/' + row.id}>
          <div className="flex items-center justify-between gap-2"><span className="studio-glyph"><FileSignature size={21} /></span><ContractBadge row={row} /></div>
          <div><h2>{row.title}</h2><p className="mt-1 text-muted">{row.client_name}</p></div>
          <div className="contract-value"><span className="text-xs font-bold text-muted">Valor do contrato</span><strong>{money(row.contract_value)}</strong>
            {row.payment_method && <p className="line-clamp-2 text-sm">{row.payment_method}</p>}</div>
          <div className="flex items-center gap-2 text-[13px] text-muted"><CalendarDays size={15} />
            {row.expires_at ? 'Vigência até ' + date(row.expires_at) : 'Atualizado em ' + date(row.updated_at)}
            <ArrowUpRight className="ml-auto text-accent" size={18} /></div>
        </Link>)}
      </div>}
    {originals.length > 0 && filter === 'todos' && <Panel className="mt-6" title="Contratos do cadastro de clientes">
      <p className="mb-3 text-muted">Os dados de cobrança ficam no cadastro. Você pode usá-los para iniciar um novo documento.</p>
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
          {can.editFinance && <Button icon={<Plus size={16} />} onClick={() => start(client)}>Usar dados</Button>}
        </div>;
      })}
    </Panel>}
    {draft && <ContractForm initial={draft} clients={clients} close={() => setDraft(undefined)} save={save} />}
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
    setBusy(true); setError('');
    try {
      const { data, error: failure } = await supabase.rpc('manage_contract', {
        contract_id: id, command, expected_at: item.updated_at, signed_on: command === 'register' ? signedOn : null
      });
      if (failure) throw failure;
      setUrl(command === 'send' && data ? appUrl() + '#/assinar/' + data : '');
      setRegister(false);
      emitChange('contracts');
    } catch (reason) { setError(friendlyError(reason)); }
    finally { await records.reload(); setBusy(false); }
  };
  const remove = async () => {
    if (!await confirm({ title: 'Excluir contrato?', message: 'O documento “' + item.title + '”, seu original, link e histórico de assinatura serão excluídos. O cliente e suas cobranças serão mantidos.' })) return;
    try { await records.remove(id); navigate('/contratos', { replace: true }); notify('Contrato excluído'); }
    catch (reason) { setError(friendlyError(reason)); }
  };
  const expired = contractStage(item) === 'expirado';
  return <>
    {back}
    <PageHeader title="Detalhes do contrato" actions={can.editFinance && <>
      {draft && <Button icon={<Pencil size={15} />} onClick={() => setEdit(item)}>Editar</Button>}
      <Button variant="ghost" iconOnly label="Excluir contrato" icon={<Trash2 size={17} />} onClick={() => void remove()} />
    </>} />
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <ContractDocument doc={item} />
      <div className="grid min-w-0 gap-4">
        <Panel className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><strong>Situação</strong><ContractBadge row={item} /></div>
          {error && !register && <ErrorBanner message={error} />}
          {draft && <p className="text-muted">Confira o texto e o original. Ao gerar o link, esta versão fica bloqueada para edição.</p>}
          {sent && <p className="text-muted">{expired ? 'O prazo de assinatura terminou.' : 'Link disponível até ' + dateTime(item.link_until) + '.'}</p>}
          {can.editFinance && <>
            {(sent || draft) && <Button variant="primary" icon={<Send size={16} />} loading={busy} onClick={() => void perform('send')}>
              {draft ? actions.send : expired ? 'Renovar link' : 'Ver link de assinatura'}</Button>}
            {sent && <Button icon={<Link2Off size={16} />} disabled={busy} onClick={() => void perform('revoke')}>{actions.revoke}</Button>}
            {draft && item.attachment_name && <Button onClick={() => { setError(''); setRegister(true); }}>{actions.register}</Button>}
            {item.contract_status === 'assinado' && <Button disabled={busy} onClick={() => void perform('close')}>{actions.close}</Button>}
          </>}
          {item.client_id && can.view('clientes') && <Link className="flex min-h-10 items-center justify-between border-t border-line pt-3" to={'/clientes/' + item.client_id}>Cadastro do cliente<ChevronRight size={16} /></Link>}
        </Panel>
        <Panel title="Linha do tempo">
          <ol className="contract-timeline">{[{ kind: 'create' as const, at: item.created_at }, ...item.history].map((entry, index) =>
            <li key={index}><span><Check size={13} /></span><div>{entry.kind === 'create' ? 'Rascunho criado' : events[entry.kind]}
              <time className="block text-[13px] text-muted" dateTime={entry.at}>{dateTime(entry.at)}</time></div></li>)}</ol>
        </Panel>
      </div>
    </div>
    {can.editFinance && edit && <ContractForm initial={edit} clients={clients} close={() => setEdit(undefined)} save={update} />}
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
