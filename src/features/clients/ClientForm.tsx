import { useEffect, useState, type FormEvent } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { friendlyError, supabase } from '@/lib/supabase';
import { emitChange } from '@/hooks/useRecords';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { uploadLogo } from '@/services/media';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { Avatar, Segmented } from '@/components/ui/Layout';
import { parseMoney } from '@/utils/format';
import { CONTRACT_STATUS_OPTIONS, PAYMENT_METHODS, projectCategory } from '@/features/clients/meta';
import { ServicePicker } from '@/features/clients/ServiceTags';
import { createDefaultStages } from '@/features/projects/stages';
import type { Client, ClientContract } from '@/types';


const blank = { name: '', company: '', category: 'servico', status: 'ativo', start_date: '', services: '', email: '', phone: '', notes: '', logo_url: '' };
const blankContract = { contract_value: '', payment_method: 'Pix', tax_id: '', contact_name: '', contract_status: 'pendente', signed_at: '', expires_at: '', contract_url: '' };
type Values = typeof blank;
type ContractValues = typeof blankContract;
const text = (value: unknown) => value == null ? '' : String(value);
const orNull = (value: string) => value.trim() || null;

/**
 * Cadastro do cliente em um só lugar: identificação com logo, contato e, para quem vê o financeiro,
 * os dados de cobrança e do contrato (gravados em client_contracts, protegidos pela RLS do financeiro).
 */
export function ClientForm({ client, defaultCategory, onClose, onSaved }: { client?: Client | null; defaultCategory?: 'servico' | 'projeto'; onClose: () => void; onSaved?: (id: string) => void }) {
  const { orgId, can } = useCurrentOrg();
  const { user } = useAuth();
  const notify = useToast();
  const [values, setValues] = useState<Values>(() => client ? {
    name: client.name, company: text(client.company), category: client.category, status: client.status, start_date: text(client.start_date),
    services: client.services.join(', '), email: text(client.email), phone: text(client.phone), notes: text(client.notes), logo_url: text(client.logo_url)
  } : { ...blank, category: defaultCategory || 'servico' });
  const [contract, setContract] = useState<ContractValues>(blankContract);
  const [hadContract, setHadContract] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (key: keyof Values, value: string) => setValues(current => ({ ...current, [key]: value }));
  const setC = (key: keyof ContractValues, value: string) => setContract(current => ({ ...current, [key]: value }));

  useEffect(() => {
    if (!client || !can.finance) return;
    void supabase.from('client_contracts').select('*').eq('client_id', client.id).maybeSingle().then(({ data }) => {
      const row = data as ClientContract | null;
      if (!row) return;
      setHadContract(true);
      setContract({ contract_value: text(row.contract_value), payment_method: text(row.payment_method) || 'Pix', tax_id: text(row.tax_id), contact_name: text(row.contact_name),
        contract_status: text(row.contract_status) || 'pendente', signed_at: text(row.signed_at), expires_at: text(row.expires_at), contract_url: text(row.contract_url) });
    });
  }, [client, can.finance]);

  const pickLogo = async (file: File | undefined) => {
    if (!file || !user) return;
    setUploading(true);
    try { set('logo_url', await uploadLogo(file, user.id)); }
    catch (failure) { notify((failure as Error).message, { error: true }); }
    finally { setUploading(false); }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!values.name.trim()) { setError('Informe o nome do cliente.'); return; }
    const raw = contract.contract_value.trim();
    const amount = raw ? parseMoney(raw) : null;
    if (amount != null && (!Number.isFinite(amount) || amount < 0)) { setError('Informe um valor contratado válido.'); return; }
    if (contract.contract_url && !/^https?:\/\//i.test(contract.contract_url)) { setError('O link do contrato precisa começar com http:// ou https://.'); return; }
    setSaving(true);
    try {
      const row = {
        name: values.name.trim(), company: orNull(values.company), category: values.category, status: values.status, start_date: values.start_date || null,
        services: values.services.split(',').map(item => item.trim()).filter(Boolean), email: orNull(values.email), phone: orNull(values.phone), notes: orNull(values.notes), logo_url: values.logo_url || null
      };
      let id = client?.id;
      if (client) {
        const { error: failure } = await supabase.from('clients').update(row).eq('id', client.id).eq('organization_id', orgId);
        if (failure) throw new Error(friendlyError(failure));
      } else {
        const { data, error: failure } = await supabase.from('clients').insert({ ...row, organization_id: orgId }).select('id').single();
        if (failure) throw new Error(friendlyError(failure));
        id = (data as { id: string }).id;
      }
      emitChange('clients');
      // Cliente de projeto já entra em Projetos: ao cadastrar (ou virar projeto), cria o projeto vinculado se ainda não houver.
      let projectNote = '';
      if (values.category === 'projeto' && client?.category !== 'projeto' && id && can.edit('demandas')) {
        const { data: existing } = await supabase.from('projects').select('id').eq('organization_id', orgId).eq('client_id', id).limit(1);
        if (!(existing as unknown[] | null)?.length) {
          const service = row.services[0];
          const { data: created, error: failure } = await supabase.from('projects').insert({
            organization_id: orgId, client_id: id, name: service ? `${row.name} · ${service}` : row.name,
            category: projectCategory(service), status: 'pendente', priority: 'normal', start_date: row.start_date,
            description: null
          }).select('id').single();
          if (failure) projectNote = ` (o projeto não foi criado: ${friendlyError(failure)})`;
          else {
            emitChange('projects');
            projectNote = ' e projeto criado em Projetos';
            try { await createDefaultStages(orgId, (created as { id: string }).id); } catch { /* sem as etapas, o projeto continua; dá para definir no escopo */ }
          }
        }
      }
      const filled = Object.entries(contract).some(([key, value]) => value && !['payment_method', 'contract_status'].includes(key));
      if (can.editFinance && id && (filled || hadContract)) {
        const { error: failure } = await supabase.from('client_contracts').upsert({
          client_id: id, organization_id: orgId, contract_value: amount, payment_method: contract.payment_method || null, tax_id: orNull(contract.tax_id),
          contact_name: orNull(contract.contact_name), contract_status: contract.contract_status, signed_at: contract.signed_at || null, expires_at: contract.expires_at || null, contract_url: orNull(contract.contract_url)
        });
        if (failure) throw new Error(`Cliente salvo, mas o financeiro não: ${friendlyError(failure)}`);
        emitChange('client_contracts');
      }
      notify(`${client ? 'Cliente atualizado' : 'Cliente cadastrado'}${projectNote}`);
      onSaved?.(id!);
      onClose();
    } catch (failure) { setError((failure as Error).message); }
    finally { setSaving(false); }
  };

  return (
    <Dialog open drawer title={client ? 'Editar cliente' : 'Novo cliente'} onClose={onClose}
      footer={<>{error && <p role="alert" className="mr-auto text-[var(--red)]">{error}</p>}<Button onClick={onClose}>Cancelar</Button><Button variant="primary" type="submit" form="client-form" loading={saving} disabled={uploading}>Salvar</Button></>}>
      <form id="client-form" noValidate onSubmit={submit} className="grid gap-6">
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 font-display text-[17px] font-medium">Identificação</legend>
          <div className="flex items-center gap-4 sm:col-span-2">
            <Avatar square name={values.name || '?'} src={values.logo_url} size={72} />
            <div className="grid gap-2">
              <span className="text-[13px] font-bold text-[var(--muted)]">Logo ou foto do cliente</span>
              <div className="flex flex-wrap gap-2">
                <label className="btn cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--accent)]" aria-busy={uploading || undefined}>
                  <ImagePlus size={16} aria-hidden />{uploading ? 'Enviando…' : values.logo_url ? 'Trocar imagem' : 'Enviar imagem'}
                  <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" disabled={uploading} onChange={event => { void pickLogo(event.target.files?.[0]); event.target.value = ''; }} />
                </label>
                {values.logo_url && <Button variant="ghost" icon={<Trash2 size={15} />} onClick={() => set('logo_url', '')}>Remover</Button>}
              </div>
              <small className="text-[var(--muted)]">PNG, JPG ou WebP. Aparece na lista, no financeiro e na nota de cobrança.</small>
            </div>
          </div>
          <TextField className="sm:col-span-2" label="Nome *" value={values.name} onChange={event => set('name', event.target.value)} autoFocus={!client} />
          <div className="grid gap-2 sm:col-span-2">
            <span className="text-[13px] font-bold text-[var(--muted)]">Tipo de cliente</span>
            <Segmented label="Tipo de cliente" value={values.category as 'servico' | 'projeto'} onChange={value => set('category', value)} options={[{ value: 'servico', label: 'Recorrente (mensal)' }, { value: 'projeto', label: 'Projeto pontual' }]} />
          </div>
          <TextField label="Razão social ou empresa" value={values.company} onChange={event => set('company', event.target.value)} />
          <SelectField label="Status da parceria" value={values.status} options={[{ value: 'ativo', label: 'Ativo' }, { value: 'pausado', label: 'Pausado' }, { value: 'encerrado', label: 'Encerrado' }]} onChange={event => set('status', event.target.value)} />
          <TextField label="Início da parceria" type="date" value={values.start_date} onChange={event => set('start_date', event.target.value)} />
          <div className="sm:col-span-2"><ServicePicker value={values.services.split(',').map(item => item.trim()).filter(Boolean)} onChange={list => set('services', list.map(item => item.replace(/,/g, ' ')).join(', '))} /></div>
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 font-display text-[17px] font-medium">Contato</legend>
          <TextField label="WhatsApp" type="tel" value={values.phone} onChange={event => set('phone', event.target.value)} />
          <TextField label="E-mail" type="email" value={values.email} onChange={event => set('email', event.target.value)} />
        </fieldset>

        {can.finance && (
          <fieldset className="grid gap-4 sm:grid-cols-2" disabled={!can.editFinance}>
            <legend className="mb-3 font-display text-[17px] font-medium">Financeiro e contrato</legend>
            <TextField label="Valor contratado (R$)" inputMode="decimal" placeholder="0,00" value={contract.contract_value} onChange={event => setC('contract_value', event.target.value)} />
            <SelectField label="Meio de pagamento" value={contract.payment_method} options={PAYMENT_METHODS.map(value => ({ value, label: value }))} onChange={event => setC('payment_method', event.target.value)} />
            <TextField label="Contato financeiro" value={contract.contact_name} onChange={event => setC('contact_name', event.target.value)} />
            <TextField label="CNPJ ou CPF" value={contract.tax_id} onChange={event => setC('tax_id', event.target.value)} />
            <SelectField label="Situação do contrato" value={contract.contract_status} options={CONTRACT_STATUS_OPTIONS} onChange={event => setC('contract_status', event.target.value)} />
            <TextField label="Assinado em" type="date" value={contract.signed_at} onChange={event => setC('signed_at', event.target.value)} />
            <TextField label="Vigência até" type="date" hint="Vazio se não houver data de fim." value={contract.expires_at} onChange={event => setC('expires_at', event.target.value)} />
            <TextField label="Link do contrato" type="url" placeholder="https://" value={contract.contract_url} onChange={event => setC('contract_url', event.target.value)} />
          </fieldset>
        )}

        <TextArea label="Observações" value={values.notes} onChange={event => set('notes', event.target.value)} />
      </form>
    </Dialog>
  );
}
