import { quickClient } from '@/features/clients/quickClient';
import { ExternalLink } from 'lucide-react';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useLookups } from '@/hooks/useLookups';
import { ResourcePage } from '@/components/ResourcePage';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { date } from '@/utils/format';
import { STATUS, WORK_STATUSES } from '@/utils/labels';
import type { LandingPage } from '@/types';

export default function LandingPagesPage() {
  const { can, orgId } = useCurrentOrg();
  const lookups = useLookups();
  return (
    <ResourcePage<LandingPage> config={{
      table: 'landing_pages', title: 'Landing Pages', entity: 'landing page', description: 'Páginas em produção e publicadas, com o link e o cliente.',
      canCreate: can.edit('landing'), canEdit: can.edit('landing'), canDelete: can.edit('landing'),
      fields: [
        { name: 'name', label: 'Nome', required: true, full: true },
        { name: 'client_id', label: 'Cliente', type: 'select', options: lookups.clientOptions },
        { name: 'project_id', label: 'Projeto', type: 'select', options: lookups.projectOptions },
        ...(can.editClients ? [{ name: 'new_client_name', label: 'Nome do novo cliente', full: true, hint: 'Sem cliente selecionado, usamos o cliente do projeto ou criamos um cadastro com este nome. Se ficar vazio, usamos o nome da página.' }] : []),
        { name: 'status', label: 'Status', type: 'select', required: true, options: WORK_STATUSES.map(value => ({ value, label: STATUS[value].label })) },
        { name: 'published_at', label: 'Publicada em', type: 'date' },
        { name: 'url', label: 'Endereço', type: 'url', placeholder: 'https://', full: true },
        { name: 'notes', label: 'Observações', type: 'textarea' }
      ],
      prepare: async values => {
        if (values.url && !/^https?:\/\//i.test(String(values.url))) throw new Error('O endereço precisa começar com http:// ou https://.');
        const { new_client_name, ...row } = values;
        const project = lookups.projects.find(item => item.id === row.project_id);
        if (row.project_id && !project && !row.client_id) throw new Error('Selecione o cliente deste projeto.');
        const clientId = row.client_id || project?.client_id;
        if (clientId && new_client_name) throw new Error('Já há um cliente vinculado. Deixe o nome do novo cliente em branco.');
        if (!clientId && !can.editClients) throw new Error('Selecione um cliente cadastrado.');
        return { ...row, client_id: clientId || await quickClient(orgId, String(new_client_name || row.name || ''), true), status: values.status || 'pendente' };
      },
      searchText: row => `${row.name} ${lookups.clientName(row.client_id)} ${row.url || ''}`, label: row => row.name,
      columns: [
        { key: 'name', label: 'Landing page', render: row => <span><strong>{row.name}</strong><small className="block text-[var(--muted)]">{lookups.clientName(row.client_id)}</small></span> },
        { key: 'status', label: 'Status', render: row => <StatusBadge status={row.status} /> },
        { key: 'published', label: 'Publicada', render: row => date(row.published_at) },
        { key: 'url', label: 'Link', render: row => row.url ? <a href={row.url} target="_blank" rel="noopener" className="inline-flex items-center gap-1">Abrir <ExternalLink size={14} aria-hidden /></a> : '—' }
      ]
    }} />
  );
}
