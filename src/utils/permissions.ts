import type { Membership, OrgRole } from '@/types';

// Espelho das políticas de RLS, usado só para a interface. A autorização efetiva está no banco.
const STAFF: OrgRole[] = ['owner', 'admin', 'manager', 'collaborator'];
const MANAGE: OrgRole[] = ['owner', 'admin', 'manager'];
const ADMIN: OrgRole[] = ['owner', 'admin'];

export function permissionsFor(member: Pick<Membership, 'role' | 'can_view_finance'> | null) {
  const role = member?.role;
  const is = (roles: OrgRole[]) => Boolean(role && roles.includes(role));
  return {
    role,
    staff: is(STAFF),
    manage: is(MANAGE),
    admin: is(ADMIN),
    owner: role === 'owner',
    client: role === 'client',
    finance: role === 'owner' || Boolean(member?.can_view_finance && (role === 'admin' || role === 'manager')),
    crm: is(MANAGE),
    editClients: is(ADMIN),
    manageMembers: role === 'owner'
  };
}
export type Permissions = ReturnType<typeof permissionsFor>;
