import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, FileText, MessageCircle, Mail } from 'lucide-react';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { friendlyError, supabase } from '@/lib/supabase';
import { ResourcePage } from '@/components/ResourcePage';
import { RecordForm, type FieldSpec } from '@/components/RecordForm';
import { Avatar } from '@/components/ui/Layout';
import { Badge } from '@/components/ui/StatusBadge';
import { contractState } from '@/utils/domain';
import { date } from '@/utils/format';
import { CONTRACT } from '@/utils/labels';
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
  { name: 'contract_status', label: 'Situação do contrato', type: 'select', required: true, options: [{ value: 'pendente', label: 'A enviar' }, { value: 'enviado', label: 'Enviado, aguardando assinatura' }, { value: 'assinado', label: 'Assinado' }, { value: 'encerrado', label: 'Encerrado' }] },
  { name: 'signed_at', label: 'Assinado em', type: 'date' },
  { name: 'expires_at', label: 'Vigência até', type: 'date', hint: 'Deixe vazio se não houver data de fim.' },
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
  // Contratos de todos os clientes, para a coluna de situação (só para quem vê o financeiro; o RLS confirma).
  const [contracts, setContracts] = useState<Record<string, ClientContract>>({});
  const loadContracts = useCallback(async () => {
    if (!can.finance) return;
    const { data } = await supabase.from('client_contracts').select('*').eq('organization_id', orgId);
    setContracts(Object.fromEntries(((data as ClientContract[] | null) || []).map(item => [item.client_id, item])));
  }, [can.finance, orgId]);
  useEffect(() => { void loadContracts(); }, [loadContracts]);

  const openContract = async (client: Client) => {
    const { data, error } = await supabase.from('client_contracts').select('*').eq('client_id', client.id).maybeSingle();
    if (error) { notify(friendlyError(error), { error: true }); return; }
    setContract({ client, data: data || { contract_status: 'pendente' } });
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
          { key: 'category', label: 'Tipo', render: row => row.category === 'projeto' ? 'Projeto pontual' : 'Recorrente' },
          { key: 'status', label: 'Parceria', render: row => <Badge tone={STATUS_TONE[row.status]}>{row.status[0].toUpperCase() + row.status.slice(1)}</Badge> },
          { key: 'since', label: 'Desde', render: row => date(row.start_date) },
          ...(can.finance ? [{ key: 'contract', label: 'Contrato', render: (row: Client) => {
            const current = contracts[row.id];
            const state = CONTRACT[contractState(current)];
            return (
              <span className="flex flex-wrap items-center gap-1.5">
                <button type="button" className="rounded-full" onClick={() => void openContract(row)} aria-label={`Contrato de ${row.name}: ${state.label}. Editar`} title="Editar contrato">
                  <Badge tone={state.tone}><FileText size={12} aria-hidden />{state.label}</Badge>
                </button>
                {current?.expires_at && <small className="text-[12px] text-[var(--muted)] tabular-nums">até {date(current.expires_at)}</small>}
                {current?.contract_url && <a className="btn btn-ghost btn-icon !size-8 !min-h-8" href={current.contract_url} target="_blank" rel="noopener" aria-label={`Abrir contrato de ${row.name}`} title="Abrir contrato"><ExternalLink size={14} /></a>}
              </span>
            );
          } }] : [])
        ],
        groups: [
          { key: 'ativos', title: 'Clientes ativos', filter: row => row.status !== 'encerrado', empty: 'Nenhum cliente ativo' },
          { key: 'encerrados', title: 'Clientes encerrados', filter: row => row.status === 'encerrado', empty: 'Nenhum cliente encerrado' }
        ],
        rowActions: row => <>
          {row.phone && <a className="btn btn-ghost btn-icon" href={`https://wa.me/${row.phone.replace(/\D/g, '').replace(/^(?!55)(\d{10,11})$/, '55$1')}`} target="_blank" rel="noopener" aria-label={`WhatsApp de ${row.name}`} title="WhatsApp"><MessageCircle size={16} /></a>}
          {row.email && <a className="btn btn-ghost btn-icon" href={`mailto:${row.email}`} aria-label={`E-mail de ${row.name}`} title="E-mail"><Mail size={16} /></a>}
        </>
      }} />
      {contract && (
        <RecordForm open title={`Contrato · ${contract.client.name}`} fields={contractFields} initial={contract.data} onClose={() => setContract(null)}
          onSubmit={async values => {
            const { error } = await supabase.from('client_contracts').upsert({ ...values, client_id: contract.client.id, organization_id: orgId });
            if (error) throw new Error(friendlyError(error));
            notify('Contrato salvo');
            void loadContracts();
          }} />
      )}
    </>
  );
}
