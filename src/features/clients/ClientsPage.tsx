import { useState } from 'react';
import { FileText, MessageCircle, Mail } from 'lucide-react';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { friendlyError, supabase } from '@/lib/supabase';
import { ResourcePage } from '@/components/ResourcePage';
import { RecordForm, type FieldSpec } from '@/components/RecordForm';
import { Button } from '@/components/ui/Button';
import { Avatar } from '@/components/ui/Layout';
import { Badge } from '@/components/ui/StatusBadge';
import { date } from '@/utils/format';
import type { Client, ClientContract } from '@/types';

const STATUS_TONE = { ativo: 'green', pausado: 'orange', encerrado: 'neutral' } as const;
const fields: FieldSpec[] = [
  { name: 'name', label: 'Nome', required: true, full: true },
  { name: 'company', label: 'Razão social ou empresa' },
  { name: 'category', label: 'Tipo de contrato', type: 'select', required: true, options: [{ value: 'servico', label: 'Recorrente' }, { value: 'projeto', label: 'Projeto pontual' }] },
  { name: 'status', label: 'Status da parceria', type: 'select', required: true, options: [{ value: 'ativo', label: 'Ativo' }, { value: 'pausado', label: 'Pausado' }, { value: 'encerrado', label: 'Encerrado' }] },
  { name: 'start_date', label: 'Início da parceria', type: 'date' },
  { name: 'email', label: 'E-mail', type: 'email' },
  { name: 'phone', label: 'WhatsApp', type: 'tel' },
  { name: 'services', label: 'Serviços contratados', hint: 'Separe por vírgulas.', full: true },
  { name: 'notes', label: 'Observações', type: 'textarea' }
];
const contractFields: FieldSpec[] = [
  { name: 'contract_value', label: 'Valor contratado (R$)', type: 'money' },
  { name: 'payment_method', label: 'Meio de pagamento', type: 'select', options: ['Pix', 'Transferência bancária', 'Boleto', 'Cartão de crédito', 'Outro'].map(value => ({ value, label: value })) },
  { name: 'tax_id', label: 'CNPJ ou CPF' },
  { name: 'contact_name', label: 'Contato financeiro' },
  { name: 'contract_url', label: 'Link do contrato', type: 'url', full: true }
];

export default function ClientsPage() {
  const { can, orgId } = useCurrentOrg();
  const notify = useToast();
  const [contract, setContract] = useState<{ client: Client; data: Partial<ClientContract> | null } | null>(null);

  const openContract = async (client: Client) => {
    const { data, error } = await supabase.from('client_contracts').select('*').eq('client_id', client.id).maybeSingle();
    if (error) { notify(friendlyError(error), { error: true }); return; }
    setContract({ client, data });
  };

  return (
    <>
      <ResourcePage<Client> config={{
        table: 'clients', title: 'Clientes', entity: 'cliente', description: 'Parcerias, contatos e serviços de cada cliente.',
        fields, order: { column: 'name', ascending: true }, canCreate: can.editClients, canEdit: can.editClients, canDelete: can.editClients,
        deleteImpact: 'Projetos, demandas e lançamentos continuam no sistema, sem o vínculo com o cliente.',
        searchText: row => `${row.name} ${row.company || ''} ${row.services.join(' ')}`, label: row => row.name,
        prepare: values => ({ ...values, services: String(values.services || '').split(',').map(item => item.trim()).filter(Boolean) }),
        columns: [
          { key: 'name', label: 'Cliente', render: row => <span className="flex items-center gap-3"><Avatar name={row.name} src={row.logo_url} /><span><strong>{row.name}</strong><small className="block text-[var(--muted)]">{row.services.join(', ') || 'Sem serviços cadastrados'}</small></span></span> },
          { key: 'category', label: 'Contrato', render: row => row.category === 'projeto' ? 'Projeto pontual' : 'Recorrente' },
          { key: 'status', label: 'Parceria', render: row => <Badge tone={STATUS_TONE[row.status]}>{row.status[0].toUpperCase() + row.status.slice(1)}</Badge> },
          { key: 'since', label: 'Desde', render: row => date(row.start_date) },
          { key: 'contact', label: 'Contato', render: row => (
            <span className="flex gap-1">
              {row.phone && <a className="btn btn-ghost btn-icon" href={`https://wa.me/${row.phone.replace(/\D/g, '').replace(/^(?!55)(\d{10,11})$/, '55$1')}`} target="_blank" rel="noopener" aria-label={`WhatsApp de ${row.name}`}><MessageCircle size={16} /></a>}
              {row.email && <a className="btn btn-ghost btn-icon" href={`mailto:${row.email}`} aria-label={`E-mail de ${row.name}`}><Mail size={16} /></a>}
              {can.finance && <Button variant="ghost" iconOnly label={`Contrato de ${row.name}`} icon={<FileText size={16} />} onClick={() => void openContract(row)} />}
            </span>
          ) }
        ]
      }} />
      {contract && (
        <RecordForm open title={`Contrato · ${contract.client.name}`} fields={contractFields} initial={contract.data} onClose={() => setContract(null)}
          onSubmit={async values => {
            const { error } = await supabase.from('client_contracts').upsert({ ...values, client_id: contract.client.id, organization_id: orgId });
            if (error) throw new Error(friendlyError(error));
            notify('Contrato salvo');
          }} />
      )}
    </>
  );
}
