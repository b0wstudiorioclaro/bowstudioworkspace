import { useState, type ChangeEvent } from 'react';
import { Download, Upload } from 'lucide-react';
import { friendlyError, localClient, supabase } from '@/lib/supabase';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { useConfirm } from '@/components/ui/Confirm';
import { Button } from '@/components/ui/Button';
import { ErrorBanner } from '@/components/ui/Feedback';
import { downloadBlob } from '@/utils/csv';
import { importLegacy, normalize, validate, type ImportReport } from '@/services/legacyImport';

const TABLES = ['clients', 'client_contracts', 'projects', 'project_deliverables', 'tasks', 'task_comments', 'events', 'leads', 'campaigns', 'campaign_costs', 'landing_pages', 'briefings', 'briefing_responses', 'approvals', 'transactions', 'team_members', 'finance_settings'];

/** Importa o backup do sistema anterior e exporta um backup completo (só o que o seu perfil pode ler). */
export function BackupSection() {
  const { orgId, can } = useCurrentOrg();
  const notify = useToast();
  const confirm = useConfirm();
  const [progress, setProgress] = useState('');
  const [report, setReport] = useState<ImportReport[] | null>(null);
  const [error, setError] = useState('');

  const exportBackup = async () => {
    setProgress('Exportando');
    const data: Record<string, unknown> = { exported_at: new Date().toISOString(), organization_id: orgId };
    for (const table of TABLES) {
      const { data: rows, error: failure } = await supabase.from(table).select('*').eq('organization_id', orgId).limit(20000);
      if (!failure) data[table] = rows;
    }
    downloadBlob(`backup-bow-${new Date().toISOString().slice(0, 10)}.json`, new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    setProgress('');
    notify('Backup baixado');
  };

  // Modo local: o arquivo .sqlite completo leva todos os dados para outro computador.
  const exportSqlite = async () => {
    if (!localClient) return;
    const bytes = await localClient.exportDatabase();
    downloadBlob(`bow-studio-${new Date().toISOString().slice(0, 10)}.sqlite`, new Blob([bytes as BlobPart], { type: 'application/vnd.sqlite3' }));
    notify('Banco SQLite baixado');
  };
  const restoreSqlite = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !localClient) return;
    if (!await confirm({ title: 'Restaurar banco?', message: 'Todos os dados deste navegador serão substituídos pelo arquivo escolhido. Baixe o banco atual antes, se quiser guardar.', confirm: 'Restaurar' })) return;
    try { await localClient.importDatabase(new Uint8Array(await file.arrayBuffer())); notify('Banco restaurado. Recarregando…'); setTimeout(() => window.location.reload(), 600); }
    catch (failure) { setError(friendlyError(failure)); }
  };

  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError(''); setReport(null);
    try {
      const collections = normalize(JSON.parse(await file.text()));
      const check = validate(collections);
      if (check.problems.length) { setError(check.problems.slice(0, 5).join(' · ')); return; }
      const summary = Object.entries(check.counts).filter(([, value]) => value).map(([name, value]) => `${value} ${name}`).join(', ');
      if (!await confirm({ title: 'Importar backup?', message: `Encontramos ${check.total} registros (${summary}). Registros já importados antes são atualizados, sem duplicar. Nada é apagado.`, confirm: 'Importar', danger: false })) return;
      setReport(await importLegacy(collections, orgId, can.finance, setProgress));
      notify('Importação concluída');
    } catch (failure) { setError(failure instanceof SyntaxError ? 'O arquivo não é um JSON válido.' : friendlyError(failure)); }
    finally { setProgress(''); }
  };

  return (
    <div className="grid gap-4">
      <p className="text-[var(--muted)]">Antes de importar, baixe um backup. A importação aceita o backup JSON do sistema anterior (v7), a exportação v8 e a exportação do Realtime Database.{!can.finance && ' Seu perfil não importa dados financeiros.'}</p>
      <div className="flex flex-wrap gap-2">
        <Button icon={<Download size={16} />} onClick={exportBackup} loading={progress === 'Exportando'}>Baixar backup (.json)</Button>
        {localClient && <Button icon={<Download size={16} />} onClick={exportSqlite}>Baixar banco (.sqlite)</Button>}
        {localClient && can.owner && <label className="btn cursor-pointer"><Upload size={16} aria-hidden />Restaurar .sqlite<input type="file" accept=".sqlite,.db,application/vnd.sqlite3,application/octet-stream" className="sr-only" onChange={restoreSqlite} /></label>}
        {can.admin && <label className="btn btn-primary cursor-pointer"><Upload size={16} aria-hidden />Importar backup anterior<input type="file" accept="application/json,.json" className="sr-only" onChange={importFile} disabled={Boolean(progress)} /></label>}
      </div>
      {progress && progress !== 'Exportando' && <p role="status">Importando: {progress}…</p>}
      {error && <ErrorBanner message={error} />}
      {report && (
        <table className="data-table"><caption className="text-left font-bold">Resultado da importação</caption>
          <thead><tr><th scope="col">Tabela</th><th scope="col">Antes</th><th scope="col">Enviados</th><th scope="col">Depois</th></tr></thead>
          <tbody>{report.map(row => <tr key={row.table}><td>{row.table}</td><td>{row.before}</td><td>{row.sent}</td><td>{row.after}</td></tr>)}</tbody>
        </table>
      )}
    </div>
  );
}
