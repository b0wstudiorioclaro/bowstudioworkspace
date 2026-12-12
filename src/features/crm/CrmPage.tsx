import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { useRecords } from '@/hooks/useRecords';
import { useLookups } from '@/hooks/useLookups';
import { useConfirm } from '@/components/ui/Confirm';
import { RecordForm } from '@/components/RecordForm';
import { Button } from '@/components/ui/Button';
import { ErrorBanner, Skeleton } from '@/components/ui/Feedback';
import { Kpi, PageHeader } from '@/components/ui/Layout';
import { date, money, percent } from '@/utils/format';
import { LEAD_STAGE, options } from '@/utils/labels';
import type { Lead, LeadStage } from '@/types';

const STAGES = Object.keys(LEAD_STAGE) as LeadStage[];

/** Funil comercial em colunas, com valor por etapa e taxa de conversão (fechados ÷ decididos). */
export default function CrmPage() {
  const { can } = useCurrentOrg();
  const notify = useToast();
  const confirm = useConfirm();
  const lookups = useLookups();
  const leads = useRecords<Lead>('leads', { order: { column: 'next_contact', ascending: true } });
  const [editing, setEditing] = useState<Lead | null | undefined>(undefined);
  const won = leads.rows.filter(lead => lead.stage === 'fechado');
  const decided = leads.rows.filter(lead => lead.stage === 'fechado' || lead.stage === 'perdido');
  const pipeline = leads.rows.filter(lead => !['fechado', 'perdido'].includes(lead.stage));
  const sum = (rows: Lead[]) => rows.reduce((total, lead) => total + (Number(lead.value) || 0), 0);
  const move = async (lead: Lead, stage: LeadStage) => {
    try { await leads.update(lead.id, { stage }); notify(`${lead.company} em ${LEAD_STAGE[stage]}`, { undo: () => leads.update(lead.id, { stage: lead.stage }) }); }
    catch (error) { notify((error as Error).message, { error: true }); }
  };

  return (
    <>
      <PageHeader title="CRM Comercial" description="Oportunidades por etapa, próximos contatos e conversão."
        actions={can.edit('crm') && <Button variant="primary" icon={<Plus size={17} />} onClick={() => setEditing(null)}>Nova oportunidade</Button>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Em negociação" value={money(sum(pipeline))} detail={`${pipeline.length} oportunidades`} />
        <Kpi label="Fechado" value={money(sum(won))} detail={`${won.length} contratos`} tone="green" />
        <Kpi label="Conversão" value={percent(decided.length ? won.length / decided.length : null)} detail="Fechados ÷ (fechados + perdidos)" />
        <Kpi label="Ticket médio" value={won.length ? money(sum(won) / won.length) : '—'} />
      </div>
      {leads.error && <div className="mb-4"><ErrorBanner message={leads.error} onRetry={leads.reload} /></div>}
      {leads.loading ? <Skeleton rows={5} /> : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,240px),1fr))] items-start gap-3">
          {STAGES.map(stage => {
            const items = leads.rows.filter(lead => lead.stage === stage);
            return (
              <section key={stage} className="panel !p-3" aria-label={LEAD_STAGE[stage]}>
                <h2 className="mb-1 text-[15px]">{LEAD_STAGE[stage]}</h2>
                <p className="mb-2 text-[12px] text-[var(--muted)] tabular-nums">{items.length} · {money(sum(items))}</p>
                <div className="grid gap-2">
                  {items.map(lead => (
                    <article key={lead.id} className="grid gap-1 rounded-2xl border border-[var(--outline)] bg-[var(--surface-1)] p-3">
                      <strong>{lead.company}</strong>
                      <small className="text-[var(--muted)]">{lead.contact || 'Sem contato'} · {lead.service || 'Sem serviço'}</small>
                      <small className="tabular-nums">{money(lead.value)} · {lead.next_contact ? `Contato ${date(lead.next_contact)}` : 'Sem próximo contato'}</small>
                      {can.edit('crm') && (
                        <div className="mt-1 flex items-center gap-1">
                          <label className="sr-only" htmlFor={`stage-${lead.id}`}>Etapa de {lead.company}</label>
                          <select id={`stage-${lead.id}`} className="control !min-h-8 !py-1 text-[13px]" value={lead.stage} onChange={event => void move(lead, event.target.value as LeadStage)}>
                            {STAGES.map(value => <option key={value} value={value}>{LEAD_STAGE[value]}</option>)}
                          </select>
                          <Button variant="ghost" iconOnly label={`Editar ${lead.company}`} icon={<Pencil size={15} />} onClick={() => setEditing(lead)} />
                          <Button variant="ghost" iconOnly label={`Excluir ${lead.company}`} icon={<Trash2 size={15} />} onClick={async () => { if (await confirm({ title: 'Excluir oportunidade?', message: `“${lead.company}” será excluída.` })) await leads.remove(lead.id).then(() => notify('Oportunidade excluída'), error => notify(error.message, { error: true })); }} />
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
      {editing !== undefined && (
        <RecordForm key={editing?.id || 'new'} open title={editing ? 'Editar oportunidade' : 'Nova oportunidade'} initial={editing || { stage: 'novo' }} onClose={() => setEditing(undefined)}
          fields={[
            { name: 'company', label: 'Empresa', required: true, full: true }, { name: 'contact', label: 'Contato' }, { name: 'service', label: 'Serviço de interesse' },
            { name: 'stage', label: 'Etapa', type: 'select', required: true, options: options(LEAD_STAGE) }, { name: 'value', label: 'Valor estimado (R$)', type: 'money' },
            { name: 'owner_id', label: 'Responsável', type: 'select', options: lookups.teamOptions }, { name: 'next_contact', label: 'Próximo contato', type: 'date' },
            { name: 'client_id', label: 'Cliente vinculado', type: 'select', options: lookups.clientOptions }, { name: 'notes', label: 'Anotações', type: 'textarea' }
          ]}
          onSubmit={async values => { if (editing) await leads.update(editing.id, values as Partial<Lead>); else await leads.insert(values as Partial<Lead>); notify(editing ? 'Oportunidade atualizada' : 'Oportunidade cadastrada'); }} />
      )}
    </>
  );
}
