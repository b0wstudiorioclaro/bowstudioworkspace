import { useMemo, useState } from 'react';
import { CircleAlert, Pencil, Plus, Trash2 } from 'lucide-react';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { friendlyError, supabase } from '@/lib/supabase';
import { useRecords } from '@/hooks/useRecords';
import { useLookups } from '@/hooks/useLookups';
import { useConfirm } from '@/components/ui/Confirm';
import { RecordForm, type FieldSpec } from '@/components/RecordForm';
import { Button } from '@/components/ui/Button';
import { DataTable, emptyRows, type Column } from '@/components/ui/DataTable';
import { ErrorBanner } from '@/components/ui/Feedback';
import { Kpi, PageHeader, Panel } from '@/components/ui/Layout';
import { Badge } from '@/components/ui/StatusBadge';
import { trafficMetrics } from '@/utils/domain';
import { money, number, percent } from '@/utils/format';
import type { Campaign, CampaignCost } from '@/types';

const STATUS_TONE = { ativa: 'green', pausada: 'orange', encerrada: 'neutral', planejada: 'blue' } as const;

/** Campanhas com CPL, CPC e CTR calculados. Verba e investimento ficam no escopo financeiro. */
export default function TrafficPage() {
  const { can, orgId } = useCurrentOrg();
  const notify = useToast();
  const confirm = useConfirm();
  const lookups = useLookups();
  const campaigns = useRecords<Campaign>('campaigns');
  const costs = useRecords<CampaignCost & { id: string }>('campaign_costs', { select: 'campaign_id, organization_id, budget, investment, id:campaign_id', order: { column: 'updated_at' }, enabled: can.finance });
  const [editing, setEditing] = useState<Campaign | null | undefined>(undefined);
  const costOf = (id: string) => costs.rows.find(row => row.campaign_id === id);
  const totals = useMemo(() => campaigns.rows.reduce((sum, row) => ({ impressions: sum.impressions + (row.impressions || 0), clicks: sum.clicks + (row.clicks || 0), leads: sum.leads + (row.leads || 0), investment: sum.investment + (Number(costOf(row.id)?.investment) || 0) }), { impressions: 0, clicks: 0, leads: 0, investment: 0 }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [campaigns.rows, costs.rows]);
  const overall = trafficMetrics(totals);

  const fields: FieldSpec[] = [
    { name: 'name', label: 'Campanha', required: true, full: true },
    { name: 'client_id', label: 'Cliente', type: 'select', options: lookups.clientOptions },
    { name: 'platform', label: 'Plataforma', type: 'select', options: ['Meta Ads', 'Google Ads', 'TikTok Ads', 'LinkedIn Ads', 'YouTube'].map(value => ({ value, label: value })) },
    { name: 'status', label: 'Status', type: 'select', required: true, options: Object.keys(STATUS_TONE).map(value => ({ value, label: value[0].toUpperCase() + value.slice(1) })) },
    { name: 'start_date', label: 'Início', type: 'date' }, { name: 'end_date', label: 'Fim', type: 'date' },
    { name: 'impressions', label: 'Impressões', type: 'number' }, { name: 'clicks', label: 'Cliques', type: 'number' },
    { name: 'leads', label: 'Leads', type: 'number' }, { name: 'conversions', label: 'Conversões', type: 'number' },
    ...(can.editFinance ? [{ name: 'budget', label: 'Verba de mídia (R$)', type: 'money' as const }, { name: 'investment', label: 'Investido (R$)', type: 'money' as const }] : [])
  ];

  const columns: Array<Column<Campaign>> = [
    { key: 'name', label: 'Campanha', render: row => <span><strong>{row.name}</strong><small className="block text-[var(--muted)]">{lookups.clientName(row.client_id)} · {row.platform || 'Sem plataforma'}</small></span> },
    { key: 'status', label: 'Status', render: row => <Badge tone={STATUS_TONE[row.status]}>{row.status[0].toUpperCase() + row.status.slice(1)}</Badge> },
    { key: 'leads', label: 'Leads', render: row => number(row.leads) },
    { key: 'ctr', label: 'CTR', render: row => percent(trafficMetrics(row).ctr) },
    ...(can.finance ? [
      { key: 'investment', label: 'Investido', render: (row: Campaign) => money(costOf(row.id)?.investment) },
      { key: 'cpl', label: 'CPL', render: (row: Campaign) => { const value = trafficMetrics({ ...row, investment: costOf(row.id)?.investment }).cpl; return value == null ? '—' : money(value); } },
      { key: 'cpc', label: 'CPC', render: (row: Campaign) => { const value = trafficMetrics({ ...row, investment: costOf(row.id)?.investment }).cpc; return value == null ? '—' : money(value); } }
    ] : []),
    { key: 'gaps', label: 'Dados', render: row => !row.impressions || !row.clicks || (can.finance && !costOf(row.id)?.investment) ? <span className="badge tone-amber"><CircleAlert size={13} aria-hidden />Incompletos</span> : <span className="badge tone-green">Completos</span> },
    ...(can.edit('trafego') ? [{ key: 'actions', label: 'Ações', className: 'w-px', render: (row: Campaign) => (
      <div className="flex gap-1">
        <Button variant="ghost" iconOnly label={`Editar ${row.name}`} icon={<Pencil size={16} />} onClick={() => setEditing(row)} />
        <Button variant="ghost" iconOnly label={`Excluir ${row.name}`} icon={<Trash2 size={16} />} onClick={async () => { if (await confirm({ title: 'Excluir campanha?', message: `“${row.name}” e os custos dela serão excluídos.` })) await campaigns.remove(row.id).then(() => notify('Campanha excluída'), error => notify(error.message, { error: true })); }} />
      </div>
    ) }] : [])
  ];

  return (
    <>
      <PageHeader title="Tráfego Pago" description="CPL = investimento ÷ leads · CPC = investimento ÷ cliques · CTR = cliques ÷ impressões. Honorários ficam no Financeiro."
        actions={can.edit('trafego') && <Button variant="primary" icon={<Plus size={17} />} onClick={() => setEditing(null)}>Nova campanha</Button>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Leads" value={number(totals.leads)} detail="Todas as campanhas" />
        <Kpi label="CTR médio" value={percent(overall.ctr)} detail={`${number(totals.clicks)} cliques`} />
        {can.finance && <Kpi label="Investido" value={money(totals.investment)} />}
        {can.finance && <Kpi label="CPL médio" value={overall.cpl == null ? '—' : money(overall.cpl)} />}
      </div>
      {campaigns.error && <div className="mb-4"><ErrorBanner message={campaigns.error} onRetry={campaigns.reload} /></div>}
      <Panel><DataTable rows={campaigns.rows} columns={columns} loading={campaigns.loading} caption="Campanhas" empty={emptyRows('Nenhuma campanha cadastrada', 'Cadastre a campanha e informe as métricas do período.')} /></Panel>
      {editing !== undefined && (
        <RecordForm key={editing?.id || 'new'} open title={editing ? 'Editar campanha' : 'Nova campanha'} fields={fields} onClose={() => setEditing(undefined)}
          initial={editing ? { ...editing, ...costOf(editing.id) } : { status: 'ativa' }}
          onSubmit={async values => {
            const { budget, investment, ...campaign } = values;
            const saved = editing ? (await campaigns.update(editing.id, campaign as Partial<Campaign>), editing) : await campaigns.insert(campaign as Partial<Campaign>);
            if (can.editFinance) {
              const { error } = await supabase.from('campaign_costs').upsert({ campaign_id: saved.id, organization_id: orgId, budget, investment });
              if (error) throw new Error(friendlyError(error));
              void costs.reload();
            }
            notify(editing ? 'Campanha atualizada' : 'Campanha cadastrada');
          }} />
      )}
    </>
  );
}
