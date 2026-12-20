import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Paperclip, PenLine, RefreshCw, Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/Confirm';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Layout';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { serviceMeta } from '@/features/clients/meta';
import { SERVICE_OF_CATEGORY } from '@/features/projects/categories';
import { useRecords } from '@/hooks/useRecords';
import { friendlyError } from '@/lib/supabase';
import { parseMoney } from '@/utils/format';
import type { Client, ClientContract, Contract, Project } from '@/types';
import { readOriginal } from './documents';
import { annexOf, buildContract, CUSTOM_SERVICE, pendingFields, pendingNames, TEMPLATES, templateOf, type ContractDetails, type ContractKind, type PartnerData } from './templates';

type Source = 'modelo' | 'arquivo';
const brl = (value: number | null | undefined) => value == null ? '' : String(value).replace('.', ',');
const validMoney = (value: number) => Number.isFinite(value) && value >= 0 && value < 1e12 && Math.abs(value * 100 - Math.round(value * 100)) <= .001;

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return <fieldset className="grid min-w-0 gap-4 border-t border-line pt-5 sm:grid-cols-2">
    <legend className="sr-only">{title}</legend>
    <div aria-hidden className="sm:col-span-2"><strong className="font-display text-[17px] font-medium">{title}</strong>{hint && <p className="text-[13px] text-muted">{hint}</p>}</div>
    {children}
  </fieldset>;
}

function ServicePicker({ pick }: { pick: (service: string) => void }) {
  const items = [...TEMPLATES, { service: CUSTOM_SERVICE, hint: templateOf(null).hint, kind: null }];
  return <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
    {items.map(item => {
      const { icon: Icon, tone } = serviceMeta(SERVICE_OF_CATEGORY[item.service] || item.service);
      return <button key={item.service} type="button" className="contract-service" onClick={() => pick(item.service)}>
        <span className={'contract-service-icon tone-' + tone}><Icon size={20} aria-hidden /></span>
        <span className="min-w-0"><strong className="block">{item.service}</strong><small className="block text-muted">{item.hint}</small>
          {item.kind && <small className="mt-1 block font-bold text-subtle">{item.kind === 'projeto' ? 'Projeto' : 'Mensal'}</small>}</span>
      </button>;
    })}
  </div>;
}

export function ContractForm({ initial, clients, previous = {}, partners, close, save }: {
  initial: Partial<Contract>; clients: Client[]; previous?: Record<string, ClientContract>; partners: PartnerData[];
  close: () => void; save: (values: Partial<Contract>) => Promise<void>;
}) {
  const { membership } = useCurrentOrg();
  const confirm = useConfirm();
  const projects = useRecords<Project>('projects', { order: { column: 'name', ascending: true } });
  const details = initial.details ?? {};
  const known = TEMPLATES.some(item => item.service === initial.service);
  // Contratos de antes dos modelos abrem como texto próprio, sem reescrever nada.
  const [service, setService] = useState(initial.id && !known ? CUSTOM_SERVICE : initial.service ?? '');
  const [customName, setCustomName] = useState(known ? '' : initial.service ?? '');
  const [kind, setKind] = useState<ContractKind>(initial.kind ?? templateOf(initial.service).kind);
  const [source, setSource] = useState<Source>(initial.id && !initial.body && initial.attachment_name ? 'arquivo' : 'modelo');
  const [title, setTitle] = useState<string | null>(initial.title ?? null);
  const [custom, setCustom] = useState<string | null>(initial.id && (details.custom_text || !initial.service) ? initial.body ?? '' : null);
  const [annex, setAnnex] = useState<string | null>(details.annex ?? null);
  const [fields, setFields] = useState({
    company_name: initial.company_name ?? membership.organization?.name ?? 'BØW Studio',
    client_id: initial.client_id ?? '', client_name: initial.client_name ?? '', project_id: initial.project_id ?? '',
    value: brl(initial.contract_value), payment_method: initial.payment_method ?? '', expires_at: initial.expires_at ?? '',
    tax_id: details.tax_id ?? '', address: details.address ?? '', representative: details.representative ?? '', representative_tax: details.representative_tax ?? '',
    project_name: details.project_name ?? '', entry: brl(details.entry), days: details.days ?? '', months: details.months ?? '', notice: details.notice ?? ''
  });
  const [attachment, setAttachment] = useState<Pick<Contract, 'attachment_name' | 'attachment_data'>>({
    attachment_name: initial.attachment_name ?? null, attachment_data: initial.attachment_data ?? null
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (key: keyof typeof fields, value: string) => setFields(current => ({ ...current, [key]: value }));
  const field = (key: keyof typeof fields) => ({ value: fields[key], onChange: (event: { target: { value: string } }) => set(key, event.target.value) });

  const own = service === CUSTOM_SERVICE;
  const serviceName = own ? customName.trim() : service;
  const fixed = kind === 'projeto';
  const amount = parseMoney(fields.value), entry = parseMoney(fields.entry);
  const autoTitle = [own ? customName.trim() || 'Contrato' : service, fields.client_name.trim()].filter(Boolean).join(' · ').slice(0, 180);
  const annexText = annex ?? annexOf(service);
  const trimmed = (value: string) => value.trim() || undefined;
  const collected: ContractDetails = {
    tax_id: trimmed(fields.tax_id), address: trimmed(fields.address), representative: trimmed(fields.representative), representative_tax: trimmed(fields.representative_tax),
    ...(fixed ? { project_name: trimmed(fields.project_name), days: trimmed(fields.days), entry: validMoney(entry) ? entry : undefined } : { months: trimmed(fields.months), notice: trimmed(fields.notice) }),
    annex: annexText
  };
  const generated = service ? buildContract({ service: serviceName, kind, details: collected, client_name: fields.client_name, company_name: fields.company_name,
    contract_value: validMoney(amount) ? amount : null, payment_method: fields.payment_method, partners }) : '';
  const body = source === 'arquivo' ? '' : custom ?? generated;
  const missing = useMemo(() => pendingFields(body), [body]);
  const clientProjects = projects.rows.filter(item => fields.client_id && item.client_id === fields.client_id);

  const pick = (name: string) => {
    setService(name); setKind(templateOf(name).kind);
    // O prazo de 40 dias vem do contrato de Landing Page do estúdio; nos outros serviços o prazo é combinado caso a caso.
    setFields(current => ({ ...current, days: current.days && current.days !== '40' ? current.days : name === 'Landing page' ? '40' : '' }));
  };
  const chooseClient = (id: string) => {
    const client = clients.find(item => item.id === id), bill = previous[id];
    setFields(current => ({ ...current, client_id: client?.id ?? '', project_id: '', ...(client ? {
      client_name: client.company || client.name, tax_id: bill?.tax_id ?? '', representative: bill?.contact_name ?? '', representative_tax: '', address: '',
      value: current.value || brl(bill?.contract_value), payment_method: current.payment_method || bill?.payment_method || ''
    } : {}) }));
  };
  const upload = async (file: File) => {
    setBusy(true); setError('');
    try { setAttachment(await readOriginal(file)); }
    catch (reason) { setError(friendlyError(reason)); }
    finally { setBusy(false); }
  };
  const restore = async () => {
    if (await confirm({ title: 'Refazer o texto?', message: 'O texto editado à mão será trocado pelo modelo, com os dados preenchidos acima.', confirm: 'Refazer texto' })) setCustom(null);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (own && !customName.trim() && !initial.id) return setError('Informe o nome do serviço.');
    if (!fields.client_name.trim()) return setError('Informe quem está contratando.');
    if (!validMoney(amount)) return setError('Informe um valor válido com até duas casas decimais.');
    if (fixed && fields.entry.trim() && (!validMoney(entry) || entry > amount)) return setError('A entrada precisa ser um valor válido, até o total do contrato.');
    if (source === 'arquivo' && !attachment.attachment_name) return setError('Escolha o arquivo do contrato.');
    const stored: ContractDetails = { ...collected, annex: annex ?? undefined, custom_text: source === 'arquivo' || custom !== null || undefined };
    setBusy(true); setError('');
    try {
      await save({
        title: title?.trim() || autoTitle, company_name: fields.company_name.trim() || membership.organization?.name || 'BØW Studio',
        client_id: fields.client_id || null, client_name: fields.client_name.trim(), contract_value: amount, payment_method: fields.payment_method.trim(),
        body: body.trim(), expires_at: fields.expires_at || null, service: serviceName || null, kind, project_id: fixed ? fields.project_id || null : null,
        details: Object.fromEntries(Object.entries(stored).filter(([, value]) => value !== undefined)), ...attachment
      });
    } catch (reason) { setError(friendlyError(reason)); }
    finally { setBusy(false); }
  };

  if (!service) return <Dialog open wide title="Novo contrato" description="Escolha o serviço. O contrato já vem com as cláusulas dele." onClose={close}><ServicePicker pick={pick} /></Dialog>;

  return <Dialog open wide title={initial.id ? 'Editar contrato' : own ? 'Novo contrato' : 'Contrato de ' + service} onClose={close}
    footer={<>{error && <p role="alert" className="mr-auto text-[var(--red)]">{error}</p>}
      <Button onClick={close}>Cancelar</Button><Button variant="primary" type="submit" form="contract-form" loading={busy}>Salvar rascunho</Button></>}>
    <form id="contract-form" onSubmit={submit} className="grid gap-6">
      <div className="grid gap-4 sm:grid-cols-2">
        {!initial.id && <Button variant="ghost" className="justify-self-start sm:col-span-2" icon={<ArrowLeft size={15} />} onClick={() => setService('')}>Trocar serviço</Button>}
        {own && <>
          <TextField label="Nome do serviço *" maxLength={80} placeholder="Ex. Consultoria" value={customName} onChange={e => setCustomName(e.target.value)} />
          <div className="field"><span className="text-[13px] font-bold text-muted">Tipo</span>
            <Segmented<ContractKind> label="Tipo do contrato" value={kind} onChange={setKind} options={[{ value: 'projeto', label: 'Projeto' }, { value: 'servico', label: 'Mensal' }]} /></div>
        </>}
        <TextField className="sm:col-span-2" label="Título do contrato" maxLength={180} value={title ?? autoTitle} onChange={e => setTitle(e.target.value)} />
      </div>

      <Section title="Cliente" hint="Ao assinar, o cadastro é criado sozinho. Se o cliente já existe, escolha na lista.">
        <SelectField label="Cliente do workspace" value={fields.client_id} placeholder="Cliente novo"
          options={clients.filter(c => !c.archived_at || c.id === fields.client_id).map(c => ({ label: c.name, value: c.id }))} onChange={e => chooseClient(e.target.value)} />
        <TextField label="Contratante *" required maxLength={200} placeholder="Razão social ou nome completo" {...field('client_name')} />
        <TextField label="CNPJ ou CPF" maxLength={40} {...field('tax_id')} />
        <TextField label="Endereço completo" maxLength={300} {...field('address')} />
        <TextField label="Quem assina pelo cliente" maxLength={160} {...field('representative')} />
        <TextField label="CPF de quem assina" maxLength={40} {...field('representative_tax')} />
      </Section>

      <Section title={fixed ? 'Valores e prazo' : 'Mensalidade e vigência'}>
        <TextField label={fixed ? 'Valor total (R$) *' : 'Valor mensal (R$) *'} required inputMode="decimal" placeholder="0,00" {...field('value')} />
        {fixed && <TextField label="Entrada (R$)" inputMode="decimal" placeholder="0,00" {...field('entry')} />}
        <TextField className={fixed ? 'sm:col-span-2' : undefined} label="Condições de pagamento" maxLength={500} placeholder={fixed ? '50% na assinatura e 50% na entrega' : 'Todo dia 10, por Pix'} {...field('payment_method')} />
        {fixed ? <TextField label="Prazo da primeira versão (dias corridos)" inputMode="numeric" maxLength={4} placeholder="Ex. 40" {...field('days')} />
          : <>
            <TextField label="Duração (meses)" inputMode="numeric" maxLength={3} hint="Em branco, o contrato fica sem prazo definido." {...field('months')} />
            <TextField label="Aviso para cancelar (dias)" inputMode="numeric" maxLength={3} placeholder="Ex. 30" {...field('notice')} />
          </>}
        <TextField label="Vigência até" type="date" {...field('expires_at')} />
      </Section>

      {fixed && <Section title="Projeto" hint="Ao assinar, o projeto aparece na aba Projetos com as etapas padrão.">
        <TextField label="Nome do projeto" maxLength={160} placeholder={[fields.client_name.trim() || 'Cliente', SERVICE_OF_CATEGORY[service] || serviceName].filter(Boolean).join(' · ')} {...field('project_name')} />
        {clientProjects.length > 0 && <SelectField label="Projeto no workspace" placeholder="Criar ao assinar" options={clientProjects.map(item => ({ value: item.id, label: item.name }))} {...field('project_id')} />}
      </Section>}

      <Section title="Texto do contrato">
        <div className="sm:col-span-2"><Segmented<Source> label="Origem do texto" value={source} onChange={setSource} options={[{ value: 'modelo', label: 'Modelo do serviço' }, { value: 'arquivo', label: 'Arquivo pronto' }]} /></div>
        {source === 'modelo' && <>
          {custom === null && <TextArea className="sm:col-span-2" label="Anexo I: o que será entregue" rows={annexOf(service).split('\n').length + 2} maxLength={30000} value={annexText} onChange={e => setAnnex(e.target.value)}
            hint="Troque cada [PREENCHER] pelo que foi combinado. Apague as linhas que não usar." />}
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted sm:col-span-2">
            {custom === null ? <><Sparkles size={15} className="shrink-0 text-accent" /><span className="min-w-0 flex-1">O texto acompanha os campos acima. Se editar aqui embaixo, ele para de acompanhar.</span></>
              : <><PenLine size={15} className="shrink-0 text-accent" /><span className="min-w-0 flex-1">Texto ajustado à mão. Os campos acima não mudam mais o texto.</span>
                <Button icon={<RefreshCw size={14} />} onClick={() => void restore()}>Refazer com o modelo</Button></>}
          </div>
          <TextArea className="sm:col-span-2" label="Contrato completo" rows={14} value={body} maxLength={100000} onChange={e => setCustom(e.target.value)} />
          {missing.length > 0 && <p className="tone-amber rounded-2xl bg-[var(--tone-amber-bg)] px-4 py-3 text-[13px] sm:col-span-2">
            <strong>Falta preencher:</strong> {pendingNames(body)}.
            {missing.some(item => item.includes('SÓCIO')) && <> Nome e CNPJ dos sócios vêm do <Link className="font-bold underline" to="/perfil">perfil de cada um</Link>.</>}
          </p>}
        </>}
        {attachment.attachment_name
          ? <div className="flex min-w-0 items-center gap-2 rounded-2xl border border-line p-3 sm:col-span-2">
              <Paperclip size={16} /><span className="min-w-0 flex-1 break-all">{attachment.attachment_name}</span>
              <Button variant="ghost" iconOnly label="Remover arquivo do rascunho" icon={<X size={16} />} onClick={() => setAttachment({ attachment_name: null, attachment_data: null })} />
            </div>
          : <TextField className="sm:col-span-2" label={source === 'arquivo' ? 'Arquivo do contrato *' : 'Arquivo anexo (opcional)'} type="file" accept=".pdf,.docx" disabled={busy}
              hint="PDF ou DOCX de até 5 MB. O cliente terá acesso ao arquivo."
              onChange={e => { const chosen = e.target.files?.[0]; if (chosen) void upload(chosen); e.target.value = ''; }} />}
      </Section>

      <details className="border-t border-line pt-4"><summary className="min-h-10 cursor-pointer font-bold">Mais opções</summary>
        <TextField className="mt-3" label="Contratada" maxLength={200} {...field('company_name')} /></details>
    </form>
  </Dialog>;
}
