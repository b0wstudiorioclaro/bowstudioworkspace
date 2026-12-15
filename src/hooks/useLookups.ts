import { useMemo } from 'react';
import { useRecords } from '@/hooks/useRecords';
import type { Client, Project, TeamMember } from '@/types';
import type { Option } from '@/components/ui/Field';

/** Clientes, projetos e equipe para seletores e para mostrar nomes nas listas. */
export function useLookups() {
  const clients = useRecords<Client>('clients', { select: 'id, name, status, category, services, logo_url, organization_id, created_at, archived_at', order: { column: 'name', ascending: true } });
  const projects = useRecords<Project>('projects', { select: 'id, name, client_id, status, deadline, start_date, organization_id, created_at, archived_at', order: { column: 'name', ascending: true } });
  const team = useRecords<TeamMember>('team_members', { select: 'id, name, user_id, organization_id, created_at, archived_at', order: { column: 'name', ascending: true } });
  return useMemo(() => {
    const byId = <T extends { id: string }>(rows: T[]) => new Map(rows.map(row => [row.id, row]));
    const clientMap = byId(clients.rows), projectMap = byId(projects.rows), teamMap = byId(team.rows);
    const toOptions = (rows: Array<{ id: string; name: string }>): Option[] => rows.map(row => ({ value: row.id, label: row.name }));
    return {
      clients: clients.rows, projects: projects.rows, team: team.rows,
      clientOptions: toOptions(clients.rows), projectOptions: toOptions(projects.rows), teamOptions: toOptions(team.rows),
      clientName: (id: string | null) => (id && clientMap.get(id)?.name) || '—',
      client: (id: string | null) => (id && clientMap.get(id)) || null,
      projectName: (id: string | null) => (id && projectMap.get(id)?.name) || '—',
      memberName: (id: string | null) => (id && teamMap.get(id)?.name) || '—',
      loading: clients.loading || projects.loading || team.loading
    };
  }, [clients.rows, projects.rows, team.rows, clients.loading, projects.loading, team.loading]);
}
