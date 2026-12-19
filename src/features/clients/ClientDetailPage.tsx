import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, CalendarClock, CheckCircle2, Plus, CircleAlert, CircleCheck, ExternalLink, FileText, FolderKanban, Hourglass, ListTodo, Mail, MessageCircle, Pencil, ReceiptText, Trash2, XCircle, type LucideIcon } from 'lucide-react';
import { friendlyError, supabase } from '@/lib/supabase';
import { emitChange, useRecords } from '@/hooks/useRecords';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { useConfirm } from '@/components/ui/Confirm';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/ui/Feedback';
import { Avatar, Kpi, Panel, Segmented } from '@/components/ui/Layout';
import { Badge, StatusBadge } from '@/components/ui/StatusBadge';
import { contractState, displayStatus, isOpenStatus, today, txState, type TxState } from '@/utils/domain';
import { cn, date, dateTime, money } from '@/utils/format';
import { CONTRACT, TX_STATE } from '@/utils/labels';
import type { AuditLog, Briefing, Client, Project, Task, Transaction } from '@/types';
import { ClientForm } from '@/features/clients/ClientForm';
import { ClientFiles } from '@/features/clients/ClientFiles';
import { useContracts } from '@/features/clients/useContracts';
import { CLIENT_STATUS, CLIENT_TYPE, CONTRACT_STATUS_OPTIONS, whatsapp } from '@/features/clients/meta';
import { InvoiceDialog } from '@/features/finance/InvoiceDialog';
import { ReceiveDialog, TransactionForm } from '@/features/finance/TransactionDialogs';
import { ServiceTags } from '@/features/clients/ServiceTags';

type Section = 'geral' | 'cadastro' | 'financeiro' | 'arquivos' | 'historico';
const STATE_ICON: Record<TxState, LucideIcon> = { pending: Hourglass, overdue: CircleAlert, paid: CircleCheck, cancelled: XCircle };
const ACTION: Record<string, string> = { insert: 'Criou', update: 'Alterou', delete: 'Excluiu' };
const ENTITY: Record<string, string> = { clients: 'cliente', projects: 'projeto', tasks: 'demanda', transactions: 'lançamento', client_files: 'arquivo', briefings: 'briefing', events: 'reunião' };

/** Página do cliente: tudo o que é dele em um lugar (projetos, demandas, financeiro, contrato, arquivos e histórico). */
export default function ClientDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { can, orgId } = useCurrentOrg();
  const notify = useToast();
  const confirm = useConfirm();
  const clients = useRecords<Client>('clients', { match: { id }, includeArchived: true });
  const projects = useRecords<Project>('projects', { match: { client_id: id }, order: { column: 'deadline', ascending: true } });
  const tasks = useRecords<Task>('tasks', { match: { client_id: id }, order: { column: 'deadline', ascending: true } });
  const briefings = useRecords<Briefing>('briefings', { match: { client_id: id }, enabled: can.view('briefings') });
  const transactions = useRecords<Transaction>('transactions', { match: { client_id: id }, order: { column: 'due_date', ascending: false }, enabled: can.finance });
  const history = useRecords<AuditLog & { id: string }>('audit_logs', { enabled: can.admin, limit: 600 });
  const contracts = useContracts();
  const [section, setSection] = useState<Section>('geral');
  const [editing, setEditing] = useState(false);
  const [invoice, setInvoice] = useState<{ transaction?: Transaction | null } | null>(null);
  const [editingTx, setEditingTx] = useState<Transaction | null | undefined>(undefined);
  const [receiving, setReceiving] = useState<Transaction | null>(null);
  const client = clients.rows[0];
  const contract = contracts[id];

  const openTasks = useMemo(() => tasks.rows.filter(task => isOpenStatus(task.status)), [tasks.rows]);
  const late = openTasks.filter(task => displayStatus(task) === 'atrasado').length;
  const activeProjects = projects.rows.filter(project => isOpenStatus(project.status));
  const finance = useMemo(() => {
    const incomes = transactions.rows.filter(row => row.type === 'income' && row.status !== 'cancelled');
    const pending = incomes.filter(row => row.status === 'pending');
    const year = today().slice(0, 4);
    return {
      pending: pending.reduce((sum, row) => sum + Number(row.amount), 0),
      overdue: pending.filter(row => txState(row) === 'overdue').reduce((sum, row) => sum + Number(row.amount), 0),
      yearPaid: incomes.filter(row => row.status === 'paid' && (row.payment_date || row.due_date || '').startsWith(year)).reduce((sum, row) => sum + Number(row.amount), 0),
      next: pending.map(row => row.due_date).filter(Boolean).sort()[0] || null
    };
  }, [transactions.rows]);
  const events = useMemo(() => {
    const ids = new Set([id, ...projects.rows.map(row => row.id), ...tasks.rows.map(row => row.id), ...transactions.rows.map(row => row.id)]);
    return history.rows.filter(row => row.entity_id && ids.has(row.entity_id)).slice(0, 60);
  }, [history.rows, id, projects.rows, tasks.rows, transactions.rows]);

  if (clients.loading) return <Skeleton rows={6} />;
  if (!client) return <EmptyState title="Cliente não encontrado" text="Ele pode ter sido excluído." action={<Link className="btn" to="/clientes"><ArrowLeft size={16} aria-hidden />Voltar para clientes</Link>} />;

  const type = CLIENT_TYPE[client.category] || CLIENT_TYPE.servico;
  const status = CLIENT_STATUS[client.status] || CLIENT_STATUS.ativo;
  const contractInfo = CONTRACT[contractState(contract)];
  const sections = ([['geral', 'Visão geral', true], ['cadastro', 'Cadastro', true], ['financeiro', 'Financeiro', can.finance], ['arquivos', 'Arquivos', true], ['historico', 'Histórico', can.admin]] as Array<[Section, string, boolean]>)
    .filter(([, , show]) => show).map(([value, label]) => ({ value, label }));

  const destroy = async () => {
    if (!await confirm({ title: 'Excluir cliente?', message: `“${client.name}” será excluído com os arquivos e dados de cobrança do cadastro. Os documentos da aba Contratos, projetos, demandas e lançamentos continuam no sistema, sem o vínculo com o cliente.` })) return;
    const { error } = await supabase.from('clients').delete().eq('id', client.id).eq('organization_id', orgId);
    if (error) { notify(friendlyError(error), { error: true }); return; }
    emitChange('clients'); emitChange('projects'); emitChange('tasks'); emitChange('transactions');
    notify(`${client.name} excluído`);
    navigate('/clientes');
  };

  const row = (label: string, value: React.ReactNode) => <div className="grid gap-0.5"><dt className="text-[12px] font-bold text-[var(--muted)]">{label}</dt><dd className="m-0 [overflow-wrap:anywhere]">{value || '—'}</dd></div>;

  return (
    <>
      <Link to="/clientes" className="mb-4 inline-flex min-h-10 items-center gap-2 text-[14px] text-[var(--muted)] no-underline hover:text-[var(--ink)]"><ArrowLeft size={16} aria-hidden />Clientes</Link>
      <header className="panel mb-4 flex flex-wrap items-center gap-4 !p-4 sm:!p-5">
        <Avatar square name={client.name} src={client.logo_url} size={72} />
        <div className="min-w-0 flex-1">
          <h1 tabIndex={-1} id="page-title" className="font-medium [overflow-wrap:anywhere]">{client.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge tone={type.tone}><type.icon size={13} aria-hidden />{type.label}</Badge>
            <Badge tone={status.tone}><status.icon size={13} aria-hidden />{status.label}</Badge>
            {can.finance && <Badge tone={contractInfo.tone}><FileText size={12} aria-hidden />{contractInfo.label}</Badge>}
            {client.services.length > 0 && <ServiceTags services={client.services} max={6} />}
            {client.start_date && <small className="text-[var(--muted)]">Desde {date(client.start_date)}</small>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {client.phone && <a className="btn btn-icon" href={whatsapp(client.phone)} target="_blank" rel="noopener" aria-label={`WhatsApp de ${client.name}`} title="WhatsApp"><MessageCircle size={16} /></a>}
          {client.email && <a className="btn btn-icon" href={`mailto:${client.email}`} aria-label={`E-mail de ${client.name}`} title="E-mail"><Mail size={16} /></a>}
          {can.finance && <Button icon={<ReceiptText size={16} />} onClick={() => setInvoice({})}>Gerar nota</Button>}
          {can.editClients && <Button variant="primary" icon={<Pencil size={16} />} onClick={() => setEditing(true)}>Editar</Button>}
          {can.editClients && <Button variant="ghost" iconOnly label={`Excluir ${client.name}`} icon={<Trash2 size={16} />} onClick={destroy} />}
        </div>
      </header>

      <div className="mb-4 overflow-x-auto pb-1"><Segmented label="Seções do cliente" value={section} onChange={setSection} options={sections} /></div>

      {section === 'geral' && (
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Projetos ativos" icon={<FolderKanban size={18} />} tone="blue" value={String(activeProjects.length)} detail={`${projects.rows.length} no total`} />
            <Kpi label="Demandas abertas" icon={<ListTodo size={18} />} tone="blue" value={String(openTasks.length)} detail={late ? <span className="font-bold text-[var(--red)]">{late} atrasada{late > 1 ? 's' : ''}</span> : 'Nenhuma atrasada'} />
            {can.finance && <Kpi label="A receber" icon={<Hourglass size={18} />} tone="amber" value={money(finance.pending)} detail={finance.overdue ? <span className="font-bold text-[var(--red)]">{money(finance.overdue)} vencido</span> : finance.next ? `Próximo vencimento ${date(finance.next)}` : 'Nada pendente'} />}
            {can.finance && <Kpi label={`Recebido em ${today().slice(0, 4)}`} icon={<ArrowUpRight size={18} />} tone="green" value={money(finance.yearPaid)} detail={contract?.contract_value != null ? `Contrato: ${money(contract.contract_value)}${client.category !== 'projeto' ? '/mês' : ''}` : 'Sem valor contratado'} />}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Projetos" actions={<Link className="btn btn-ghost" to="/projetos">Ver todos</Link>}>
              {projects.loading ? <Skeleton rows={3} /> : projects.rows.length ? (
                <ul className="grid">{projects.rows.map(project => (
                  <li key={project.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] py-2.5 first:border-0">
                    <span className="min-w-0"><strong className="block">{project.name}</strong><small className="text-[var(--muted)]">{project.category || 'Projeto'}{project.deadline && ` · entrega ${date(project.deadline)}`}</small></span>
                    <StatusBadge status={project.status} />
                  </li>))}</ul>
              ) : <EmptyState icon={FolderKanban} title="Nenhum projeto" />}
            </Panel>
            <Panel title="Demandas abertas" actions={<Link className="btn btn-ghost" to="/demandas">Ver quadro</Link>}>
              {tasks.loading ? <Skeleton rows={3} /> : openTasks.length ? (
                <ul className="grid">{openTasks.slice(0, 12).map(task => (
                  <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] py-2.5 first:border-0">
                    <span className="min-w-0"><strong className="block">{task.title}</strong><small className="inline-flex items-center gap-1 text-[var(--muted)]"><CalendarClock size={12} aria-hidden />{task.deadline ? `${date(task.deadline)}${task.deadline_time ? ` às ${task.deadline_time.slice(0, 5)}` : ''}` : 'Sem prazo'}</small></span>
                    <StatusBadge status={displayStatus(task)} />
                  </li>))}</ul>
              ) : <EmptyState icon={ListTodo} title="Nenhuma demanda aberta" />}
            </Panel>
          </div>
          {can.view('briefings') && briefings.rows.length > 0 && (
            <Panel title="Briefings">
              <ul className="grid">{briefings.rows.map(item => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] py-2.5 first:border-0">
                  <Link to={`/briefings/${item.id}`} className="font-bold">{item.title}</Link>
                  <small className="text-[var(--muted)]">{item.responded_at ? `Respondido em ${date(item.responded_at)}` : `Enviado em ${date(item.sent_at)}`}</small>
                </li>))}</ul>
            </Panel>
          )}
        </div>
      )}

      {section === 'cadastro' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Dados do cliente" actions={can.editClients && <Button variant="ghost" icon={<Pencil size={15} />} onClick={() => setEditing(true)}>Editar</Button>}>
            <dl className="grid gap-4 sm:grid-cols-2">
              {row('Nome', client.name)}{row('Razão social ou empresa', client.company)}
              {row('Tipo', type.label)}{row('Parceria', status.label)}
              {row('Início', date(client.start_date))}{row('Serviços', client.services.length ? <ServiceTags services={client.services} max={10} /> : null)}
              {row('WhatsApp', client.phone)}{row('E-mail', client.email)}
              <div className="sm:col-span-2">{row('Observações', client.notes && <span className="whitespace-pre-wrap">{client.notes}</span>)}</div>
            </dl>
          </Panel>
          {can.finance && (
            <Panel title="Financeiro e contrato" actions={<Link className="btn" to={'/contratos?cliente=' + id}><FileText size={16} />Ver contratos</Link>}>
              <dl className="grid gap-4 sm:grid-cols-2">
                {row('Valor contratado', contract?.contract_value != null ? `${money(contract.contract_value)}${client.category !== 'projeto' ? ' por mês' : ''}` : null)}
                {row('Meio de pagamento', contract?.payment_method)}
                {row('Contato financeiro', contract?.contact_name)}{row('CNPJ ou CPF', contract?.tax_id)}
                {row('Situação do contrato', <Badge tone={contractInfo.tone}><FileText size={12} aria-hidden />{CONTRACT_STATUS_OPTIONS.find(item => item.value === contract?.contract_status)?.label || contractInfo.label}</Badge>)}
                {row('Assinado em', contract?.signed_at && date(contract.signed_at))}
                {row('Vigência até', contract?.expires_at && date(contract.expires_at))}
                {row('Contrato', contract?.contract_url && <a href={contract.contract_url} target="_blank" rel="noopener" className="inline-flex items-center gap-1">Abrir contrato <ExternalLink size={13} aria-hidden /></a>)}
              </dl>
            </Panel>
          )}
        </div>
      )}

      {section === 'financeiro' && can.finance && (
        <Panel title="Lançamentos do cliente" actions={<span className="flex flex-wrap gap-2">{can.editFinance && <Button icon={<Plus size={16} />} onClick={() => setEditingTx(null)}>Novo lançamento</Button>}<Button variant="primary" icon={<ReceiptText size={16} />} onClick={() => setInvoice({})}>Gerar nota de cobrança</Button></span>}>
          {transactions.error && <ErrorBanner message={transactions.error} onRetry={transactions.reload} />}
          {transactions.loading ? <Skeleton rows={4} /> : transactions.rows.length ? (
            <ul className="grid">{transactions.rows.map(item => {
              const state = txState(item);
              const Icon = STATE_ICON[state];
              const incoming = item.type === 'income' || item.type === 'transfer_in';
              return (
                <li key={item.id} className="flex flex-wrap items-center gap-3 border-t border-[var(--line)] py-2.5 first:border-0">
                  <span className="min-w-0 flex-1"><strong className="block">{item.description}</strong><small className="text-[var(--muted)]">Vence {date(item.due_date)}{item.invoice_ref && ` · Nota ${item.invoice_ref}`}</small></span>
                  <Badge tone={TX_STATE[state].tone}><Icon size={13} aria-hidden />{state === 'paid' && incoming ? 'Recebido' : TX_STATE[state].label}</Badge>
                  <strong className={cn('w-32 text-right tabular-nums', item.status === 'cancelled' ? 'text-[var(--muted)] line-through' : incoming ? 'text-[var(--income)]' : 'text-[var(--expense)]')}>{incoming ? '+ ' : '− '}{money(Number(item.amount))}</strong>
                  <span className="flex gap-1">
                    {item.type === 'income' && <Button variant="ghost" iconOnly label={`Gerar nota de ${item.description}`} icon={<ReceiptText size={16} />} onClick={() => setInvoice({ transaction: item })} />}
                    {can.editFinance && item.status === 'pending' && <Button variant="ghost" iconOnly label={`Marcar ${item.description} como ${incoming ? 'recebido' : 'pago'}`} icon={<CheckCircle2 size={16} />} onClick={() => setReceiving(item)} />}
                    {can.editFinance && <Button variant="ghost" iconOnly label={`Editar ${item.description}`} icon={<Pencil size={16} />} onClick={() => setEditingTx(item)} />}
                  </span>
                </li>
              );
            })}</ul>
          ) : <EmptyState icon={ReceiptText} title="Nenhum lançamento vinculado" text="Gere uma nota de cobrança para lançar a primeira conta a receber." />}
        </Panel>
      )}

      {editingTx !== undefined && <TransactionForm editing={editingTx} preset={{ client_id: client.id, category: client.category === 'projeto' ? 'Projeto' : 'Serviço recorrente' }} api={transactions} onClose={() => setEditingTx(undefined)} />}
      {receiving && <ReceiveDialog key={receiving.id} transaction={receiving} api={transactions} onClose={() => setReceiving(null)} />}

      {section === 'arquivos' && <ClientFiles clientId={client.id} clientName={client.name} />}

      {section === 'historico' && can.admin && (
        <Panel title="Atividade">
          {history.loading ? <Skeleton rows={4} /> : events.length ? (
            <ul className="grid">{events.map(item => (
              <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-2 border-t border-[var(--line)] py-2 first:border-0">
                <span>{ACTION[item.action] || item.action} {ENTITY[item.entity_type] || item.entity_type}{item.summary && <strong> “{item.summary}”</strong>}</span>
                <time className="text-[12px] text-[var(--muted)]">{dateTime(item.created_at)}</time>
              </li>))}</ul>
          ) : <EmptyState title="Sem atividade registrada" />}
        </Panel>
      )}

      {editing && <ClientForm client={client} onClose={() => setEditing(false)} />}
      {invoice && <InvoiceDialog transaction={invoice.transaction} clientId={client.id} onClose={() => setInvoice(null)} />}
    </>
  );
}
