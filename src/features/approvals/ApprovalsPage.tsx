import { useState } from 'react';
import { Check, ExternalLink, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useRecords } from '@/hooks/useRecords';
import { useLookups } from '@/hooks/useLookups';
import { useConfirm } from '@/components/ui/Confirm';
import { RecordForm } from '@/components/RecordForm';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextArea } from '@/components/ui/Field';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/ui/Feedback';
import { PageHeader, Panel } from '@/components/ui/Layout';
import { Badge } from '@/components/ui/StatusBadge';
import { dateTime } from '@/utils/format';
import { APPROVAL } from '@/utils/labels';
import type { Approval, ApprovalStatus } from '@/types';

export default function ApprovalsPage() {
  const { can } = useCurrentOrg();
  const { user } = useAuth();
  const notify = useToast();
  const confirm = useConfirm();
  const lookups = useLookups();
  const approvals = useRecords<Approval>('approvals', { realtime: true });
  const [creating, setCreating] = useState(false);
  const [deciding, setDeciding] = useState<{ approval: Approval; status: ApprovalStatus } | null>(null);
  const [comment, setComment] = useState('');

  const decide = async () => {
    if (!deciding) return;
    if (deciding.status === 'changes_requested' && !comment.trim()) { notify('Descreva os ajustes que você precisa.', { error: true }); return; }
    try {
      await approvals.update(deciding.approval.id, { status: deciding.status, decision_comment: comment.trim() || null, decided_at: new Date().toISOString() });
      notify(deciding.status === 'approved' ? 'Material aprovado' : 'Ajustes enviados para a equipe');
      setDeciding(null); setComment('');
    } catch (error) { notify((error as Error).message, { error: true }); }
  };

  return (
    <>
      <PageHeader title="Aprovações" description={can.client ? 'Materiais aguardando a sua aprovação.' : 'Materiais enviados para o cliente aprovar.'}
        actions={can.manage && <Button variant="primary" icon={<Plus size={17} />} onClick={() => setCreating(true)}>Pedir aprovação</Button>} />
      {approvals.error && <div className="mb-4"><ErrorBanner message={approvals.error} onRetry={approvals.reload} /></div>}
      {approvals.loading ? <Skeleton /> : !approvals.rows.length ? <Panel><EmptyState title="Nada para aprovar" text={can.manage ? 'Peça a aprovação de um material para o cliente.' : 'Quando houver material para aprovar, ele aparece aqui.'} /></Panel> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {approvals.rows.map(item => (
            <Panel key={item.id}>
              <div className="grid gap-3">
                <div className="flex items-start justify-between gap-2"><div><h3>{item.title}</h3><small className="text-[var(--muted)]">{lookups.clientName(item.client_id)} · {dateTime(item.created_at)}</small></div><Badge tone={APPROVAL[item.status].tone}>{APPROVAL[item.status].label}</Badge></div>
                {item.description && <p className="whitespace-pre-line">{item.description}</p>}
                {item.link_url && <a href={item.link_url} target="_blank" rel="noopener" className="inline-flex items-center gap-1 font-bold">Ver material <ExternalLink size={14} aria-hidden /></a>}
                {item.decision_comment && <p className="rounded-xl bg-[var(--surface-2)] p-3 text-[13px]"><strong>Comentário: </strong>{item.decision_comment}</p>}
                <div className="flex flex-wrap gap-2">
                  {item.status === 'pending' && (can.client || can.manage) && <>
                    <Button variant="primary" icon={<Check size={16} />} onClick={() => setDeciding({ approval: item, status: 'approved' })}>Aprovar</Button>
                    <Button icon={<RotateCcw size={16} />} onClick={() => setDeciding({ approval: item, status: 'changes_requested' })}>Pedir ajustes</Button>
                  </>}
                  {item.status !== 'pending' && can.manage && <Button variant="ghost" icon={<RotateCcw size={16} />} onClick={() => void approvals.update(item.id, { status: 'pending', decision_comment: null, decided_at: null })}>Reenviar</Button>}
                  {can.manage && <Button variant="ghost" iconOnly label={`Excluir ${item.title}`} icon={<Trash2 size={16} />} onClick={async () => { if (await confirm({ title: 'Excluir aprovação?', message: `“${item.title}” será excluída.` })) await approvals.remove(item.id).then(() => notify('Aprovação excluída'), error => notify(error.message, { error: true })); }} />}
                </div>
              </div>
            </Panel>
          ))}
        </div>
      )}
      {creating && <RecordForm open title="Pedir aprovação" submitLabel="Enviar para aprovação" onClose={() => setCreating(false)}
        fields={[
          { name: 'title', label: 'Material', required: true, full: true },
          { name: 'client_id', label: 'Cliente', type: 'select', required: true, options: lookups.clientOptions },
          { name: 'project_id', label: 'Projeto', type: 'select', options: lookups.projectOptions },
          { name: 'link_url', label: 'Link do material', type: 'url', placeholder: 'https://', full: true },
          { name: 'description', label: 'O que o cliente deve avaliar', type: 'textarea' }
        ]}
        onSubmit={async values => {
          if (values.link_url && !/^https?:\/\//i.test(String(values.link_url))) throw new Error('O link precisa começar com http:// ou https://.');
          await approvals.insert({ ...values, requested_by: user?.id } as Partial<Approval>);
          notify('Aprovação enviada ao cliente');
        }} />}
      <Dialog open={Boolean(deciding)} title={deciding?.status === 'approved' ? 'Aprovar material' : 'Pedir ajustes'} onClose={() => setDeciding(null)}
        footer={<><Button onClick={() => setDeciding(null)}>Cancelar</Button><Button variant="primary" onClick={decide}>{deciding?.status === 'approved' ? 'Aprovar' : 'Enviar ajustes'}</Button></>}>
        <TextArea label={deciding?.status === 'approved' ? 'Comentário (opcional)' : 'O que precisa mudar *'} value={comment} onChange={event => setComment(event.target.value)} />
      </Dialog>
    </>
  );
}
