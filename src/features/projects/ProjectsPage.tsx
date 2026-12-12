import { useMemo } from 'react';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useLookups } from '@/hooks/useLookups';
import { useRecords } from '@/hooks/useRecords';
import { ResourcePage } from '@/components/ResourcePage';
import { Badge, StatusBadge } from '@/components/ui/StatusBadge';
import { projectHealth, projectProgress, type Health } from '@/utils/domain';
import { date } from '@/utils/format';
import { PRIORITY, STATUS, WORK_STATUSES, options } from '@/utils/labels';
import type { Project, Task } from '@/types';

const HEALTH: Record<Health, { label: string; tone: string }> = { no_prazo: { label: 'No prazo', tone: 'green' }, em_risco: { label: 'Em risco', tone: 'amber' }, atrasado: { label: 'Atrasado', tone: 'red' }, concluido: { label: 'Concluído', tone: 'neutral' } };
const CATEGORIES = ['Identidade visual', 'Branding', 'Landing page', 'Website institucional', 'Social media', 'Tráfego pago', 'Produção audiovisual', 'Outro'];

export default function ProjectsPage() {
  const { can } = useCurrentOrg();
  const lookups = useLookups();
  const tasks = useRecords<Task>('tasks', { select: 'id, project_id, status, archived_at, organization_id, created_at' });
  const progress = useMemo(() => (project: Project) => projectProgress(project, tasks.rows), [tasks.rows]);
  return (
    <ResourcePage<Project> config={{
      table: 'projects', title: 'Projetos', entity: 'projeto', description: 'Progresso calculado pelas demandas concluídas e saúde de cada projeto pelo prazo.',
      order: { column: 'deadline', ascending: true }, canCreate: can.manage, canEdit: can.manage, canDelete: can.manage,
      deleteImpact: 'As demandas e os lançamentos continuam no sistema, sem o vínculo com o projeto.',
      fields: [
        { name: 'name', label: 'Nome do projeto', required: true, full: true },
        { name: 'client_id', label: 'Cliente', type: 'select', options: lookups.clientOptions },
        { name: 'category', label: 'Categoria', type: 'select', options: CATEGORIES.map(value => ({ value, label: value })) },
        { name: 'status', label: 'Status', type: 'select', required: true, options: WORK_STATUSES.map(value => ({ value, label: STATUS[value].label })) },
        { name: 'priority', label: 'Prioridade', type: 'select', required: true, options: options(PRIORITY) },
        { name: 'start_date', label: 'Início', type: 'date' },
        { name: 'deadline', label: 'Entrega', type: 'date' },
        { name: 'description', label: 'Escopo e observações', type: 'textarea' }
      ],
      prepare: values => {
        if (values.deadline && values.start_date && String(values.deadline) < String(values.start_date)) throw new Error('A entrega precisa ser igual ou posterior ao início.');
        return { ...values, status: values.status || 'pendente', priority: values.priority || 'normal' };
      },
      searchText: row => `${row.name} ${lookups.clientName(row.client_id)} ${row.category || ''}`, label: row => row.name,
      columns: [
        { key: 'name', label: 'Projeto', render: row => <span><strong>{row.name}</strong><small className="block text-[var(--muted)]">{lookups.clientName(row.client_id)} · {row.category || 'Sem categoria'}</small></span> },
        { key: 'status', label: 'Status', render: row => <StatusBadge status={row.status} /> },
        { key: 'progress', label: 'Progresso', render: row => { const value = progress(row); return <span className="flex min-w-32 items-center gap-2"><progress className="h-1.5 flex-1 accent-[var(--brand)]" max={100} value={value.percent} aria-label={`Progresso de ${row.name}`} /><b className="tabular-nums">{value.percent}%</b></span>; } },
        { key: 'health', label: 'Saúde', render: row => { const health = HEALTH[projectHealth(row, progress(row).percent)]; return <Badge tone={health.tone}>{health.label}</Badge>; } },
        { key: 'deadline', label: 'Entrega', render: row => date(row.deadline) }
      ]
    }} />
  );
}
