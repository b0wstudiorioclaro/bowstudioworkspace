import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Copy, FolderPlus, ListPlus, RotateCcw, Send, Trash2, XCircle } from 'lucide-react';
import { friendlyError, supabase } from '@/lib/supabase';
import { emitChange } from '@/hooks/useRecords';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useConfirm } from '@/components/ui/Confirm';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorBanner, Skeleton } from '@/components/ui/Feedback';
import { PageHeader, Panel } from '@/components/ui/Layout';
import { Badge } from '@/components/ui/StatusBadge';
import { date, dateTime } from '@/utils/format';
import { shiftDay, today } from '@/utils/domain';
import type { Briefing, BriefingResponse, BriefingType } from '@/types';
import { asText, readable, typesLabel, type Answers } from '@/features/briefings/forms';
import { briefingStatus } from '@/features/briefings/BriefingsPage';
import { ShareBriefing } from '@/features/briefings/ShareBriefing';

const STARTER: Record<BriefingType, Array<[string, string, number]>> = {
  landing: [['Estruturar o wireframe da landing page', 'Landing Page', 3], ['Escrever a copy da landing page', 'Landing Page', 5], ['Desenvolver e publicar a landing page', 'Landing Page', 12]],
  social: [['Planejar o calendário editorial', 'Social Media', 3], ['Definir a linha visual dos posts', 'Social Media', 5]],
  traffic: [['Configurar contas, pixel e conversões', 'Tráfego Pago', 2], ['Montar a estrutura das campanhas', 'Tráfego Pago', 5]],
  identity: [['Montar o painel de referências', 'Identidade Visual', 3], ['Criar as propostas de logotipo', 'Identidade Visual', 10]]
};
const CATEGORY: Partial<Record<BriefingType, string>> = { identity: 'Identidade visual', landing: 'Landing page', social: 'Social media', traffic: 'Tráfego pago' };

export default function BriefingDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { orgId, can } = useCurrentOrg();
  const { user } = useAuth();
  const notify = useToast();
  const confirm = useConfirm();
  const [briefing, setBriefing] = useState<Briefing | null | undefined>(undefined);
  const [response, setResponse] = useState<BriefingResponse | null>(null);
  const [error, setError] = useState('');
  const [sharing, setSharing] = useState(false);
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    const [{ data, error: failure }, answer] = await Promise.all([
      supabase.from('briefings').select('*').eq('id', id).eq('organization_id', orgId).maybeSingle(),
      supabase.from('briefing_responses').select('*').eq('briefing_id', id).maybeSingle()
    ]);
    setError(failure ? friendlyError(failure) : '');
    setBriefing((data as Briefing) || null);
    setResponse((answer.data as BriefingResponse) || null);
  }, [id, orgId]);
  useEffect(() => { void load(); }, [load]);

  const run = async (key: string, action: () => Promise<void>, message: string) => {
    setBusy(key);
    try { await action(); notify(message); await load(); } catch (failure) { notify(friendlyError(failure), { error: true }); } finally { setBusy(''); }
  };
  const patch = async (values: Partial<Briefing>) => { const { error: failure } = await supabase.from('briefings').update(values).eq('id', id); if (failure) throw failure; };

  if (briefing === undefined) return <Skeleton rows={6} />;
  if (!briefing) return <Panel><EmptyState title="Briefing indisponível" text={error || 'Ele foi excluído ou você não tem acesso.'} action={<Link className="btn" to="/briefings">Voltar para briefings</Link>} /></Panel>;
  const status = briefingStatus(briefing);
  const answers = (response?.answers || {}) as Answers;

  const createProject = () => run('project', async () => {
    const name = `${typesLabel(briefing.types)} · ${briefing.client_name}`.slice(0, 160);
    const { data, error: failure } = await supabase.from('projects').insert({ organization_id: orgId, client_id: briefing.client_id, name, category: briefing.types.length === 1 ? CATEGORY[briefing.types[0]] : 'Outro', start_date: today(), description: asText(briefing.types, answers).slice(0, 6000) }).select('id').single();
    if (failure) throw failure;
    await patch({ project_id: data.id });
  }, 'Projeto criado com as respostas no escopo');

  const createTasks = async () => {
    const plan = briefing.types.flatMap(type => STARTER[type]);
    if (!await confirm({ title: 'Criar demandas iniciais?', message: `Serão criadas ${plan.length} demandas pendentes para ${briefing.client_name}: ${plan.map(item => item[0]).join('; ')}.`, confirm: 'Criar demandas', danger: false })) return;
    await run('tasks', async () => {
      const { error: failure } = await supabase.from('tasks').insert(plan.map(([title, category, days]) => ({ organization_id: orgId, title, category, client_id: briefing.client_id, project_id: briefing.project_id, briefing_id: briefing.id, deadline: shiftDay(today(), days), created_by: user?.id, description: `Criada a partir do briefing “${briefing.title}”.` })));
      if (failure) throw failure;
      emitChange('tasks');
    }, `${plan.length} demandas criadas`);
  };

  const clearAnswers = async () => {
    if (!await confirm({ title: 'Apagar as respostas?', message: 'As respostas serão apagadas e o link volta a aceitar uma nova resposta. Projetos e demandas já criados continuam.', confirm: 'Apagar respostas' })) return;
    await run('clear', async () => {
      const { error: failure } = await supabase.from('briefing_responses').delete().eq('briefing_id', id);
      if (failure) throw failure;
      await patch({ responded_at: null, reviewed_at: null, closed_at: null, expires_at: briefing.expires_at && briefing.expires_at >= today() ? briefing.expires_at : shiftDay(today(), 7) });
    }, 'Respostas apagadas. O link aceita uma nova resposta');
  };

  const remove = async () => {
    if (!await confirm({ title: 'Excluir briefing?', message: `“${briefing.title}” será excluído com as respostas e o link deixa de funcionar.` })) return;
    const { error: failure } = await supabase.from('briefings').delete().eq('id', id);
    if (failure) { notify(friendlyError(failure), { error: true }); return; }
    notify('Briefing excluído');
    navigate('/briefings');
  };

  return (
    <>
      <PageHeader title={briefing.title} description={`${briefing.client_name} · ${typesLabel(briefing.types)}`}
        actions={<>
          <Link className="btn btn-ghost" to="/briefings"><ArrowLeft size={16} aria-hidden />Briefings</Link>
          {!response && !briefing.closed_at && <Button icon={<Send size={16} />} onClick={() => setSharing(true)}>Enviar link</Button>}
          {can.edit('briefings') && !response && (briefing.closed_at
            ? <Button icon={<RotateCcw size={16} />} loading={busy === 'reopen'} onClick={() => run('reopen', () => patch({ closed_at: null, expires_at: briefing.expires_at && briefing.expires_at >= today() ? briefing.expires_at : shiftDay(today(), 7) }), 'Link reaberto')}>Reabrir link</Button>
            : <Button variant="ghost" icon={<XCircle size={16} />} loading={busy === 'close'} onClick={() => run('close', () => patch({ closed_at: new Date().toISOString() }), 'Link encerrado')}>Encerrar link</Button>)}
          {can.edit('briefings') && <Button variant="danger" icon={<Trash2 size={16} />} onClick={remove}>Excluir</Button>}
        </>} />
      {error && <ErrorBanner message={error} onRetry={load} />}
      <div className="grid gap-4">
        <Panel>
          <dl className="grid grid-cols-2 gap-4 md:grid-cols-5">
            <div><dt className="text-[12px] text-[var(--muted)]">Status</dt><dd><Badge tone={status.tone}>{status.label}</Badge></dd></div>
            <div><dt className="text-[12px] text-[var(--muted)]">Enviado em</dt><dd className="font-bold">{date(briefing.sent_at)}</dd></div>
            <div><dt className="text-[12px] text-[var(--muted)]">Prazo</dt><dd className="font-bold">{date(briefing.expires_at)}</dd></div>
            <div><dt className="text-[12px] text-[var(--muted)]">Respondido em</dt><dd className="font-bold">{dateTime(response?.submitted_at)}</dd></div>
            <div><dt className="text-[12px] text-[var(--muted)]">Preenchido por</dt><dd className="font-bold">{response?.respondent_name || '—'}</dd></div>
          </dl>
        </Panel>
        {response ? (
          <>
            {can.edit('briefings') && (
              <Panel title="Próximos passos">
                <div className="flex flex-wrap gap-2">
                  {!briefing.project_id && <Button variant="primary" icon={<FolderPlus size={16} />} loading={busy === 'project'} onClick={createProject}>Criar projeto</Button>}
                  <Button icon={<ListPlus size={16} />} loading={busy === 'tasks'} onClick={createTasks}>Criar demandas iniciais</Button>
                  <Button icon={<Copy size={16} />} onClick={async () => { await navigator.clipboard.writeText(`${briefing.title}\n\n${asText(briefing.types, answers)}`).then(() => notify('Respostas copiadas'), () => notify('Não foi possível copiar.', { error: true })); }}>Copiar respostas</Button>
                  <Button icon={briefing.reviewed_at ? <RotateCcw size={16} /> : <Check size={16} />} onClick={() => run('review', () => patch({ reviewed_at: briefing.reviewed_at ? null : new Date().toISOString() }), 'Briefing atualizado')}>{briefing.reviewed_at ? 'Reabrir análise' : 'Marcar como analisado'}</Button>
                  <Button variant="danger" icon={<Trash2 size={16} />} loading={busy === 'clear'} onClick={clearAnswers}>Apagar respostas</Button>
                </div>
              </Panel>
            )}
            {readable(briefing.types, answers).map(section => (
              <Panel key={section.id} title={section.title}>
                <dl className="grid gap-3">
                  {section.items.map(item => (
                    <div key={item.label} className="grid gap-1.5 border-t border-[var(--line)] pt-3.5 first:border-0 first:pt-0 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-6">
                      <dt className="text-[13.5px] font-medium leading-snug text-[var(--muted)]">{item.label}</dt><dd className={`m-0 text-[15px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere] ${item.value ? 'font-medium text-[var(--ink)]' : 'italic text-[var(--subtle)]'}`}>{item.value || 'Sem resposta'}</dd>
                    </div>
                  ))}
                </dl>
              </Panel>
            ))}
          </>
        ) : <Panel><EmptyState title={briefing.closed_at ? 'O link foi encerrado sem resposta' : 'Aguardando as respostas do cliente'} text="Reenvie o link ou confira as perguntas que o cliente vai ver." action={<Button onClick={() => setSharing(true)} icon={<Send size={16} />}>Enviar link</Button>} /></Panel>}
      </div>
      {sharing && <ShareBriefing briefing={briefing} onClose={() => setSharing(false)} />}
    </>
  );
}
