import { useMemo, useState } from 'react';
import { Wand2 } from 'lucide-react';
import { friendlyError, supabase } from '@/lib/supabase';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { useToast } from '@/contexts/ToastContext';
import { emitChange, useRecords } from '@/hooks/useRecords';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { projectCategory } from '@/features/clients/meta';
import { useTags } from '@/features/tags/useTags';
import { inferProjectCategory, PROJECT_CATEGORIES, SERVICE_OF_CATEGORY, SERVICE_OF_TASK } from '@/features/projects/categories';
import { createDefaultStages } from '@/features/projects/stages';
import { readMedia } from '@/features/projects/media';
import type { Client, Project, Task } from '@/types';

interface Plan {
  categories: Array<{ project: Project; category: string }>;
  missing: Client[];
  services: Array<{ client: Client; services: string[] }>;
}

/**
 * Organiza as categorias em um clique, depois de mostrar o que vai mudar:
 * projetos sem categoria (ou com nome antigo) ganham a categoria padrão, clientes de projeto sem projeto
 * ganham o projeto vinculado e clientes sem serviço ganham os serviços dos seus projetos e demandas.
 * Nada é apagado; só preenche o que está vazio ou padroniza o nome.
 */
export function OrganizeCategories() {
  const { can, orgId } = useCurrentOrg();
  const notify = useToast();
  const { forScope } = useTags();
  const projects = useRecords<Project>('projects', { select: 'id, name, description, category, client_id, status, archived_at, organization_id, created_at' });
  const clients = useRecords<Client>('clients', { select: 'id, name, category, status, services, start_date, organization_id, created_at, archived_at' });
  const tasks = useRecords<Task>('tasks', { select: 'id, client_id, category, organization_id, created_at, archived_at', limit: 10000 });
  const [open, setOpen] = useState(false);
  const [running, setRunning] = useState(false);

  const plan = useMemo<Plan>(() => {
    const tagNames = forScope('projetos').map(tag => tag.name);
    const known = new Set([...PROJECT_CATEGORIES, ...tagNames]);
    const clientById = new Map(clients.rows.map(client => [client.id, client]));
    const categories = projects.rows.flatMap(project => {
      const current = (project.category || '').trim();
      if (current && known.has(current)) return [];
      const client = project.client_id ? clientById.get(project.client_id) : undefined;
      const next = inferProjectCategory(current) || inferProjectCategory(`${project.name} ${readMedia(project).notes}`)
        || (client?.services?.[0] ? projectCategory(client.services[0]) : null);
      return next && next !== current ? [{ project, category: next }] : [];
    });
    const withProject = new Set(projects.rows.map(project => project.client_id).filter(Boolean));
    const missing = clients.rows.filter(client => client.category === 'projeto' && client.status !== 'encerrado' && !withProject.has(client.id));
    const services = clients.rows.filter(client => !(client.services || []).length).flatMap(client => {
      const fromProjects = projects.rows.filter(project => project.client_id === client.id)
        .map(project => SERVICE_OF_CATEGORY[categories.find(item => item.project.id === project.id)?.category || project.category || '']);
      const fromTasks = tasks.rows.filter(task => task.client_id === client.id).map(task => SERVICE_OF_TASK[task.category || '']);
      const found = [...new Set([...fromProjects, ...fromTasks].filter(Boolean))];
      return found.length ? [{ client, services: found }] : [];
    });
    return {
      categories: can.manage ? categories : [],
      missing: can.edit('demandas') ? missing : [],
      services: can.edit('clientes') ? services : []
    };
  }, [projects.rows, clients.rows, tasks.rows, forScope, can]);

  const total = plan.categories.length + plan.missing.length + plan.services.length;
  if (!total) return null;

  const apply = async () => {
    setRunning(true);
    let done = 0;
    try {
      for (const { project, category } of plan.categories) {
        const { error } = await supabase.from('projects').update({ category }).eq('id', project.id).eq('organization_id', orgId);
        if (error) throw new Error(friendlyError(error));
        done++;
      }
      for (const client of plan.missing) {
        const service = client.services?.[0];
        const { data: created, error } = await supabase.from('projects').insert({
          organization_id: orgId, client_id: client.id, name: service ? `${client.name} · ${service}` : client.name, category: projectCategory(service),
          status: 'pendente', priority: 'normal', start_date: client.start_date, description: null
        }).select('id').single();
        if (error) throw new Error(friendlyError(error));
        await createDefaultStages(orgId, (created as { id: string }).id);
        done++;
      }
      for (const { client, services } of plan.services) {
        const { error } = await supabase.from('clients').update({ services }).eq('id', client.id).eq('organization_id', orgId);
        if (error) throw new Error(friendlyError(error));
        done++;
      }
      notify(`${done} ${done === 1 ? 'ajuste feito' : 'ajustes feitos'}`);
      setOpen(false);
    } catch (failure) {
      notify(`${done} ajustes feitos; parou em um erro: ${(failure as Error).message}`, { error: true });
    } finally {
      emitChange('projects'); emitChange('clients');
      setRunning(false);
    }
  };

  return (
    <>
      <Button icon={<Wand2 size={16} />} onClick={() => setOpen(true)}>Organizar ({total})</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Organizar categorias" description="Confira antes de aplicar. Só preenche o que está vazio ou padroniza o nome; nada é apagado."
        footer={<><Button onClick={() => setOpen(false)}>Cancelar</Button><Button variant="primary" loading={running} onClick={() => void apply()}>Aplicar {total} {total === 1 ? 'ajuste' : 'ajustes'}</Button></>}>
        <div className="grid gap-5 text-[14px]">
          {plan.categories.length > 0 && (
            <section>
              <h3 className="mb-2 font-display text-[15px] font-medium">Categoria dos projetos ({plan.categories.length})</h3>
              <ul className="grid gap-1.5">{plan.categories.map(({ project, category }) => <li key={project.id} className="flex flex-wrap justify-between gap-2"><span className="min-w-0 truncate">{project.name}</span><span className="text-[var(--muted)]">{project.category ? `${project.category} → ` : ''}<strong className="text-[var(--ink)]">{category}</strong></span></li>)}</ul>
            </section>
          )}
          {plan.missing.length > 0 && (
            <section>
              <h3 className="mb-2 font-display text-[15px] font-medium">Clientes de projeto sem projeto ({plan.missing.length})</h3>
              <ul className="grid gap-1.5">{plan.missing.map(client => <li key={client.id}>{client.name} <span className="text-[var(--muted)]">ganha um projeto em Projetos</span></li>)}</ul>
            </section>
          )}
          {plan.services.length > 0 && (
            <section>
              <h3 className="mb-2 font-display text-[15px] font-medium">Clientes sem serviço cadastrado ({plan.services.length})</h3>
              <ul className="grid gap-1.5">{plan.services.map(({ client, services }) => <li key={client.id} className="flex flex-wrap justify-between gap-2"><span>{client.name}</span><strong>{services.join(', ')}</strong></li>)}</ul>
            </section>
          )}
        </div>
      </Dialog>
    </>
  );
}
