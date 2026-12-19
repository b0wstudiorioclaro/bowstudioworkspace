import { useState, type FormEvent } from 'react';
import { Paperclip, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { friendlyError } from '@/lib/supabase';
import { parseMoney } from '@/utils/format';
import type { Client, Contract } from '@/types';
import { readOriginal } from './documents';

export function ContractForm({ initial, clients, close, save }: {
  initial: Partial<Contract>; clients: Client[]; close: () => void; save: (values: Partial<Contract>) => Promise<void>;
}) {
  const { membership } = useCurrentOrg();
  const [fields, setFields] = useState({
    title: initial.title ?? '', company_name: initial.company_name ?? membership.organization?.name ?? 'BØW Studio',
    client_id: initial.client_id ?? '', client_name: initial.client_name ?? '', value: String(initial.contract_value ?? '').replace('.', ','),
    payment_method: initial.payment_method ?? '', expires_at: initial.expires_at ?? '', body: initial.body ?? ''
  });
  const [attachment, setAttachment] = useState<Pick<Contract, 'attachment_name' | 'attachment_data'>>({
    attachment_name: initial.attachment_name ?? null, attachment_data: initial.attachment_data ?? null
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (key: keyof typeof fields, value: string) => setFields(current => ({ ...current, [key]: value }));
  const upload = async (file: File) => {
    setBusy(true); setError('');
    try { setAttachment(await readOriginal(file)); }
    catch (reason) { setError(friendlyError(reason)); }
    finally { setBusy(false); }
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const { title, client_id, client_name, company_name, body, payment_method, expires_at } = fields;
    const amount = parseMoney(fields.value);
    if (!title.trim() || !client_name.trim() || !company_name.trim()) return setError('Preencha o título e os nomes das duas partes.');
    if (!Number.isFinite(amount) || amount < 0 || amount >= 1e12 || Math.abs(amount * 100 - Math.round(amount * 100)) > .001) return setError('Informe um valor válido com até duas casas decimais.');
    setBusy(true); setError('');
    try {
      await save({ title: title.trim(), company_name: company_name.trim(), client_id: client_id || null, client_name: client_name.trim(),
        contract_value: amount, payment_method: payment_method.trim(), body: body.trim(), expires_at: expires_at || null, ...attachment });
    } catch (reason) { setError(friendlyError(reason)); }
    finally { setBusy(false); }
  };
  return <Dialog open wide title={initial.id ? 'Editar contrato' : 'Novo contrato'} onClose={close}
    footer={<>{error && <p role="alert" className="mr-auto text-[var(--red)]">{error}</p>}
      <Button onClick={close}>Cancelar</Button><Button variant="primary" type="submit" form="contract-form" loading={busy}>Salvar rascunho</Button></>}>
    <form id="contract-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <TextField className="sm:col-span-2" label="Título do contrato *" autoFocus required maxLength={180} value={fields.title} onChange={e => set('title', e.target.value)} placeholder="Ex. Desenvolvimento de site" />
      <SelectField label="Cliente do workspace" value={fields.client_id} placeholder="Informar sem vínculo"
        options={clients.filter(c => !c.archived_at || c.id === fields.client_id).map(c => ({ label: c.name, value: c.id }))}
        onChange={e => {
          const client = clients.find(c => c.id === e.target.value);
          setFields({ ...fields, client_id: client?.id ?? '', client_name: client?.company || client?.name || '' });
        }} />
      <TextField label="Contratante *" required maxLength={200} value={fields.client_name} onChange={e => set('client_name', e.target.value)} />
      <TextField label="Contratada *" required maxLength={200} value={fields.company_name} onChange={e => set('company_name', e.target.value)} />
      <TextField label="Vigência até" type="date" value={fields.expires_at} onChange={e => set('expires_at', e.target.value)} />
      <TextField label="Valor do contrato (R$) *" required inputMode="decimal" placeholder="0,00" value={fields.value} onChange={e => set('value', e.target.value)} />
      <TextField label="Condições de pagamento" maxLength={500} placeholder="50% na assinatura e 50% na entrega" value={fields.payment_method} onChange={e => set('payment_method', e.target.value)} />
      <TextArea className="sm:col-span-2" label="Texto do contrato" rows={7} value={fields.body} maxLength={100000}
        placeholder="Cole o contrato aqui ou anexe o documento original abaixo." onChange={e => set('body', e.target.value)} />
      {attachment.attachment_name
        ? <div className="flex min-w-0 items-center gap-2 rounded-2xl border border-line p-3 sm:col-span-2">
            <Paperclip size={16} /><span className="min-w-0 flex-1 break-all">{attachment.attachment_name}</span>
            <Button variant="ghost" iconOnly label="Remover arquivo do rascunho" icon={<X size={16} />} onClick={() => setAttachment({ attachment_name: null, attachment_data: null })} />
          </div>
        : <TextField className="sm:col-span-2" label="Arquivo original" type="file" accept=".pdf,.docx" disabled={busy}
            hint="PDF ou DOCX de até 5 MB. O cliente terá acesso ao arquivo junto com o texto."
            onChange={e => { const file = e.target.files?.[0]; if (file) void upload(file); e.target.value = ''; }} />}
    </form>
  </Dialog>;
}
