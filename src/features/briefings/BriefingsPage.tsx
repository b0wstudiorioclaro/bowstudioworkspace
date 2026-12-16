import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, Globe, Image, Send, Star, Target, Trash2 } from 'lucide-react';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useRecords } from '@/hooks/useRecords';
import { useLookups } from '@/hooks/useLookups';
import { useConfirm } from '@/components/ui/Confirm';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Checkbox, SelectField, TextArea, TextField } from '@/components/ui/Field';
import { DataTable, emptyRows, type Column } from '@/components/ui/DataTable';
import { ErrorBanner } from '@/components/ui/Feedback';
import { PageHeader, Panel } from '@/components/ui/Layout';
import { Badge } from '@/components/ui/StatusBadge';
import { date } from '@/utils/format';
import { shiftDay, today } from '@/utils/domain';
import type { Briefing, BriefingType } from '@/types';
import { ALL_TYPES, BRIEFING_TYPES, typesLabel } from '@/features/briefings/forms';
import { ShareBriefing } from '@/features/briefings/ShareBriefing';

/** Mesmas cores das categorias de serviço dos clientes. */
const TYPE_TONE: Record<string, string> = { landing: 'cyan', social: 'pink', traffic: 'blue', identity: 'purple', all: 'orange' };

export const briefingStatus = (row: Briefing): { label: string; tone: string } =>
  row.reviewed_at ? { label: 'Analisado', tone: 'green' } : row.responded_at ? { label: 'Respondido', tone: 'blue' } : row.closed_at ? { label: 'Encerrado', tone: 'neutral' }
    : row.expires_at && row.expires_at < today() ? { label: 'Expirado', tone: 'red' } : { label: 'Aguardando resposta', tone: 'amber' };
const ICONS = { landing: Globe, social: Image, traffic: Target, identity: Star } as const;

export default function BriefingsPage() {
  const { can } = useCurrentOrg();
  const { user } = useAuth();
  const notify = useToast();
  const confirm = useConfirm();
  const lookups = useLookups();
  const briefings = useRecords<Briefing>('briefings', { order: { column: 'sent_at' }, realtime: true });
  const [creating, setCreating] = useState<BriefingType[] | null>(null);
  const [sharing, setSharing] = useState<Briefing | null>(null);
  const [query, setQuery] = useState('');
  const rows = useMemo(() => briefings.rows.filter(row => !row.message?.startsWith('BOWDECK1:') && `${row.title} ${row.client_name}`.toLowerCase().includes(query.toLowerCase())), [briefings.rows, query]);

  const remove = async (row: Briefing) => {
    if (!await confirm({ title: 'Excluir briefing?', message: `“${row.title}” será excluído com as respostas. O link deixa de funcionar. Projetos e demandas criados a partir dele continuam.` })) return;
    try { await briefings.remove(row.id); notify('Briefing excluído'); } catch (error) { notify((error as Error).message, { error: true }); }
  };

  const columns: Array<Column<Briefing>> = [
    { key: 'title', label: 'Briefing', render: row => <Link to={`/briefings/${row.id}`} className="font-bold text-[var(--ink)]">{row.title}<small className="block font-normal text-[var(--muted)]">{row.client_name}</small></Link> },
    { key: 'types', label: 'Serviços', render: row => <span className="flex flex-wrap gap-1">{row.types.map(type => <Badge key={type} tone={TYPE_TONE[type]}>{BRIEFING_TYPES.find(item => item.id === type)?.label}</Badge>)}</span> },
    { key: 'status', label: 'Status', render: row => { const status = briefingStatus(row); return <Badge tone={status.tone}>{status.label}</Badge>; } },
    { key: 'sent', label: 'Enviado', render: row => date(row.sent_at) },
    { key: 'answer', label: 'Resposta', render: row => row.responded_at ? date(row.responded_at) : row.expires_at ? `Até ${date(row.expires_at)}` : '—' },
    { key: 'actions', label: 'Ações', className: 'w-px', render: row => (
      <div className="flex gap-1">
        {!row.responded_at && !row.closed_at && <Button variant="ghost" iconOnly label={`Enviar ${row.title}`} icon={<Send size={16} />} onClick={() => setSharing(row)} />}
        {can.edit('briefings') && <Button variant="ghost" iconOnly label={`Excluir ${row.title}`} icon={<Trash2 size={16} />} onClick={() => void remove(row)} />}
      </div>
    ) }
  ];

  return (
    <>
      <PageHeader title="Briefings" description="Envie o questionário, o cliente responde pelo link e as respostas voltam para cá."
        actions={can.edit('briefings') && <Button variant="primary" icon={<ClipboardList size={17} />} onClick={() => setCreating([])}>Novo briefing</Button>} />
      {can.edit('briefings') && (
        <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
          {[...BRIEFING_TYPES.map(type => ({ ...type, types: [type.id] })), { id: 'all', label: 'Completo', summary: 'Os quatro questionários em um único link.', types: ALL_TYPES }].map(item => {
            const Icon = item.id === 'all' ? ClipboardList : ICONS[item.id as BriefingType];
            return (
              <button key={item.id} type="button" onClick={() => setCreating(item.types)} className={`panel grid content-start gap-2 !p-4 text-left transition-colors hover:border-[var(--line-strong)] ${item.id === 'all' ? 'col-span-2 border-[var(--accent-border)] md:col-span-1' : ''}`}>
                <span className={`badge tone-${TYPE_TONE[item.id] || 'orange'} !grid size-10 place-items-center !rounded-xl !p-0`}><Icon size={19} aria-hidden /></span>
                <strong className="font-display text-[18px] leading-tight font-medium tracking-[.01em]">{item.label}</strong><small className="text-[13px] leading-snug text-[var(--muted)]">{item.summary}</small>
              </button>
            );
          })}
        </div>
      )}
      {briefings.error && <div className="mb-4"><ErrorBanner message={briefings.error} onRetry={briefings.reload} /></div>}
      <Panel>
        <input className="control mb-4 max-w-sm" aria-label="Buscar briefing" placeholder="Buscar por cliente ou título" value={query} onChange={event => setQuery(event.target.value)} />
        <DataTable rows={rows} columns={columns} loading={briefings.loading} caption="Briefings" empty={emptyRows('Nenhum briefing enviado ainda', 'Escolha um tipo acima para gerar o link e mandar ao cliente.')} />
      </Panel>
      {creating && <NewBriefing preset={creating} onClose={() => setCreating(null)} onCreate={async values => {
        const created = await briefings.insert({ ...values, created_by: user?.id } as Partial<Briefing>);
        notify('Link do briefing gerado');
        setSharing(created);
      }} clientOptions={lookups.clientOptions} projects={lookups.projects} clientName={lookups.clientName} />}
      {sharing && <ShareBriefing briefing={sharing} phone={lookups.clients.find(client => client.id === sharing.client_id)?.phone} onClose={() => setSharing(null)} />}
    </>
  );
}

function NewBriefing({ preset, onClose, onCreate, clientOptions, projects, clientName }: {
  preset: BriefingType[]; onClose: () => void; onCreate: (values: Partial<Briefing>) => Promise<void>;
  clientOptions: Array<{ value: string; label: string }>; projects: Array<{ id: string; name: string; client_id: string | null }>; clientName: (id: string | null) => string;
}) {
  const [types, setTypes] = useState<BriefingType[]>(preset);
  const [clientId, setClientId] = useState('');
  const [freeName, setFreeName] = useState('');
  const [projectId, setProjectId] = useState('');
  const [expires, setExpires] = useState(shiftDay(today(), 7));
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('Este questionário ajuda a gente a entender o seu negócio antes de começar. Leva uns 10 minutos.');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const toggle = (id: BriefingType, on: boolean) => setTypes(list => on ? [...new Set([...list, id])] : list.filter(item => item !== id));
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const name = clientId ? clientName(clientId) : freeName.trim();
    if (!types.length) { setError('Marque pelo menos um serviço.'); return; }
    if (!name) { setError('Escolha um cliente ou informe o nome da empresa.'); return; }
    if (expires < today()) { setError('O prazo precisa ser hoje ou uma data futura.'); return; }
    setSaving(true); setError('');
    try {
      await onCreate({ types: ALL_TYPES.filter(id => types.includes(id)), client_id: clientId || null, client_name: name, project_id: projectId || null, expires_at: expires,
        title: (title.trim() || `${typesLabel(types)} · ${name}`).slice(0, 160), message: message.trim() || null });
      onClose();
    } catch (failure) { setError((failure as Error).message); } finally { setSaving(false); }
  };
  return (
    <Dialog open title="Novo briefing" description="O cliente recebe um link para responder pelo celular ou computador, sem precisar de conta." onClose={onClose}
      footer={<>{error && <p role="alert" className="mr-auto text-[var(--red)]">{error}</p>}<Button onClick={onClose}>Cancelar</Button><Button variant="primary" type="submit" form="briefing-form" loading={saving}>Gerar link</Button></>}>
      <form id="briefing-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <fieldset className="sm:col-span-2"><legend className="mb-1 text-[13px] font-bold text-[var(--muted)]">Serviços do briefing</legend>
          <div className="grid grid-cols-2 gap-x-4">
            {BRIEFING_TYPES.map(type => <Checkbox key={type.id} label={type.label} checked={types.includes(type.id)} onChange={event => toggle(type.id, event.target.checked)} />)}
            <Checkbox label="Completo (todos)" checked={types.length === ALL_TYPES.length} onChange={event => setTypes(event.target.checked ? ALL_TYPES : [])} />
          </div>
        </fieldset>
        <SelectField label="Cliente" value={clientId} options={clientOptions} placeholder="Cliente sem cadastro" onChange={event => { setClientId(event.target.value); setProjectId(''); }} />
        {!clientId && <TextField label="Nome da empresa" value={freeName} onChange={event => setFreeName(event.target.value)} />}
        <SelectField label="Projeto" value={projectId} placeholder="Sem projeto" options={projects.filter(project => !clientId || project.client_id === clientId).map(project => ({ value: project.id, label: project.name }))} onChange={event => setProjectId(event.target.value)} />
        <TextField label="Prazo para resposta" type="date" min={today()} value={expires} onChange={event => setExpires(event.target.value)} />
        <TextField className="sm:col-span-2" label="Título" hint="Se ficar em branco, usa os serviços e o nome do cliente." value={title} onChange={event => setTitle(event.target.value)} />
        <TextArea className="sm:col-span-2" label="Mensagem para o cliente" value={message} onChange={event => setMessage(event.target.value)} />
      </form>
    </Dialog>
  );
}
