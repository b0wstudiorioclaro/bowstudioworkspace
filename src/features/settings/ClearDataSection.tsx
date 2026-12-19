import { useState } from 'react';
import { AlertTriangle, Download, Eraser } from 'lucide-react';
import { friendlyError, supabase } from '@/lib/supabase';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { emitChange } from '@/hooks/useRecords';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextField } from '@/components/ui/Field';
import { downloadBackup } from '@/services/backup';

/**
 * Ordem de exclusão: primeiro o que depende de outros registros (comentários, aprovações, demandas),
 * por último os clientes. Equipe, acessos, configurações, tags, cores e dados de cobrança ficam.
 */
const ORDER: Array<{ table: string; label: string }> = [
  { table: 'approvals', label: 'Aprovações' },
  { table: 'task_comments', label: 'Comentários das demandas' },
  { table: 'tasks', label: 'Demandas e conteúdos' },
  { table: 'mind_maps', label: 'Mapas mentais' },
  { table: 'project_deliverables', label: 'Entregáveis' },
  { table: 'projects', label: 'Projetos' },
  { table: 'briefing_responses', label: 'Respostas de briefings' },
  { table: 'briefings', label: 'Briefings' },
  { table: 'campaign_costs', label: 'Custos de campanhas' },
  { table: 'campaigns', label: 'Campanhas' },
  { table: 'landing_pages', label: 'Landing pages' },
  { table: 'events', label: 'Agenda' },
  { table: 'leads', label: 'CRM' },
  { table: 'transactions', label: 'Lançamentos financeiros' },
  { table: 'contracts', label: 'Contratos' },
  { table: 'client_contracts', label: 'Dados de cobrança dos clientes' },
  { table: 'client_files', label: 'Arquivos dos clientes' },
  { table: 'clients', label: 'Clientes' }
];
const WORD = 'LIMPAR';

/** Zera os dados de operação e mantém a plataforma pronta para recomeçar. Só o sócio vê. */
export function ClearDataSection() {
  const { orgId, can } = useCurrentOrg();
  const notify = useToast();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [step, setStep] = useState('');
  const [backingUp, setBackingUp] = useState(false);
  const [error, setError] = useState('');

  const backup = async () => {
    setBackingUp(true);
    try { await downloadBackup(orgId, can); notify('Backup baixado'); }
    finally { setBackingUp(false); }
  };

  const clear = async () => {
    if (typed.trim().toUpperCase() !== WORD) return;
    setError('');
    try {
      // Arquivos enviados ficam no Storage: remove os objetos antes de apagar os registros.
      setStep('Arquivos enviados');
      const { data: files } = await supabase.from('client_files').select('file_path').eq('organization_id', orgId).limit(20000);
      const paths = ((files as Array<{ file_path: string | null }> | null) || []).map(file => file.file_path).filter((path): path is string => Boolean(path));
      for (let index = 0; index < paths.length; index += 100) await supabase.storage.from('org-files').remove(paths.slice(index, index + 100));

      for (const { table, label } of ORDER) {
        setStep(label);
        const { error: failure } = await supabase.from(table).delete().eq('organization_id', orgId);
        if (failure) throw new Error(`${label}: ${friendlyError(failure)}`);
        emitChange(table);
      }
      // Avisos antigos apontam para registros que não existem mais (cada pessoa só apaga os seus).
      await supabase.from('notifications').delete().eq('organization_id', orgId);
      emitChange('notifications');
      notify('Dados limpos. A plataforma está pronta para recomeçar.');
      setOpen(false); setTyped('');
    } catch (failure) {
      setError(`A limpeza parou em ${(failure as Error).message}. O que já foi apagado não volta; rode de novo para terminar.`);
    } finally { setStep(''); }
  };

  return (
    <div className="grid max-w-2xl gap-4">
      <div className="flex gap-3 rounded-2xl border border-[color-mix(in_srgb,var(--red)_45%,transparent)] bg-[color-mix(in_srgb,var(--red)_8%,transparent)] p-4">
        <AlertTriangle size={20} className="mt-0.5 shrink-0 text-[var(--red)]" aria-hidden />
        <div className="grid gap-2 text-[14px]">
          <strong>Apaga todos os dados de operação</strong>
          <p className="text-[var(--muted)] text-pretty">Clientes, contratos, arquivos, projetos, mapas mentais, demandas, briefings, agenda, CRM, campanhas, landing pages e lançamentos financeiros. Não dá para desfazer.</p>
          <p className="text-[var(--muted)] text-pretty">Continuam: a equipe e os acessos, as configurações da organização, as tags, as cores e os dados da nota de cobrança.</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button icon={<Download size={16} />} loading={backingUp} onClick={() => void backup()}>Baixar backup antes</Button>
        <Button variant="danger" icon={<Eraser size={16} />} onClick={() => { setOpen(true); setTyped(''); setError(''); }}>Limpar dados</Button>
      </div>

      <Dialog open={open} onClose={() => !step && setOpen(false)} title="Limpar todos os dados?" description="Esta ação apaga os registros de operação da organização para sempre."
        footer={<><Button onClick={() => setOpen(false)} disabled={Boolean(step)} autoFocus>Cancelar</Button><Button variant="danger" icon={<Eraser size={16} />} loading={Boolean(step)} disabled={typed.trim().toUpperCase() !== WORD} onClick={() => void clear()}>Apagar tudo</Button></>}>
        <div className="grid gap-4 text-[14px]">
          <p className="text-pretty">Se ainda não baixou, <button type="button" className="font-bold text-[var(--accent)] underline underline-offset-2" onClick={() => void backup()}>baixe o backup</button> antes. Para confirmar, digite <strong>{WORD}</strong>.</p>
          <TextField label={`Digite ${WORD} para confirmar`} value={typed} onChange={event => setTyped(event.target.value)} autoComplete="off" spellCheck={false} />
          {step && <p role="status" className="text-[var(--muted)]">Apagando: {step}…</p>}
          {error && <p role="alert" className="text-[var(--red)]">{error}</p>}
        </div>
      </Dialog>
    </div>
  );
}
