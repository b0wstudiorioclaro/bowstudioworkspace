import { Link } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { isLocalMode } from '@/lib/supabase';
import { useProfileAvatars } from '@/hooks/useProfileAvatars';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrentOrg } from '@/contexts/OrgContext';
import { ResourcePage } from '@/components/ResourcePage';
import { Avatar } from '@/components/ui/Layout';
import { PhotoButton } from '@/components/ui/PhotoButton';
import { Badge } from '@/components/ui/StatusBadge';
import type { TeamMember } from '@/types';

/** Pessoas que recebem demandas. Quem tem login aparece como "com acesso"; convites ficam em Configurações. */
export default function TeamPage() {
  const { can } = useCurrentOrg();
  const { user } = useAuth();
  // Foto escolhida por cada pessoa no próprio perfil; a foto cadastrada no integrante fica como alternativa.
  const { avatars, reload: loadAvatars } = useProfileAvatars();
  return (
    <ResourcePage<TeamMember> config={{
      table: 'team_members', title: 'Equipe', entity: 'integrante', description: `Responsáveis pelas demandas. Para dar acesso ao sistema, use ${isLocalMode ? 'Criar acesso' : 'Convidar pessoa'}.`,
      toolbar: can.manageMembers && <Link to="/configuracoes?secao=acessos" className="btn"><UserPlus size={17} aria-hidden />{isLocalMode ? 'Criar acesso' : 'Convidar pessoa'}</Link>,
      order: { column: 'name', ascending: true }, canCreate: can.edit('equipe'), canEdit: can.edit('equipe'), canDelete: can.edit('equipe'),
      deleteImpact: 'As demandas atribuídas ficam sem responsável.',
      fields: [
        { name: 'name', label: 'Nome', required: true, full: true },
        { name: 'role_title', label: 'Função' },
        { name: 'skills', label: 'Habilidades', hint: 'Ex.: Branding, Meta Ads, Copywriting.' }
      ],
      searchText: row => `${row.name} ${row.role_title || ''} ${row.skills || ''}`, label: row => row.name,
      columns: [
        { key: 'name', label: 'Integrante', render: row => <span className="flex items-center gap-3"><Avatar name={row.name} src={(row.user_id && avatars[row.user_id]) || row.photo_url} size={40} /><span><strong>{row.name}</strong>{row.user_id === user?.id && <small className="block text-[var(--muted)]">Você</small>}</span></span> },
        { key: 'role', label: 'Função', render: row => row.role_title || '—' },
        { key: 'skills', label: 'Habilidades', render: row => row.skills || '—' },
        { key: 'access', label: 'Acesso', render: row => row.user_id ? <Badge tone="green">Com acesso</Badge> : <Badge>Sem login</Badge> }
      ],
      rowActions: row => row.user_id && row.user_id === user?.id ? <PhotoButton compact onDone={() => void loadAvatars()} /> : null
    }} />
  );
}
