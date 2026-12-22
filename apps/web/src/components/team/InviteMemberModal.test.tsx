import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { RoleDto, TeamDto } from '@avantcrm/contracts';
import { AuthContext } from '../../auth/auth-context';
import type { AuthContextValue } from '../../auth/auth-context';
import { InviteMemberModal } from './TeamModals';

const roles: RoleDto[] = [
  { id: 'role-seller', name: 'Vendedor/SDR', level: 1, dataScope: 'OWN', permissions: ['vendas.create'] },
  { id: 'role-manager', name: 'Gerente Comercial', level: 2, dataScope: 'TEAM', permissions: ['vendas.create', 'equipe.manage'] },
  { id: 'role-owner', name: 'Dono', level: 4, dataScope: 'ALL', permissions: ['vendas.create', 'equipe.manage', 'tenant.roles'] },
];

const teams: TeamDto[] = [
  { id: 'team-sales', name: 'Comercial', desc: '', color: '#FA541C', managerId: null, managerName: null, members: [] },
];

function renderInviteModal(level: 1 | 4): string {
  const role: RoleDto = {
    id: `current-role-${level}`,
    name: 'Cargo atual',
    level,
    dataScope: level === 4 ? 'ALL' : 'OWN',
    permissions: ['equipe.manage'],
  };
  const auth: AuthContextValue = {
    user: {
      id: 'current-user',
      tenantId: 'tenant-1',
      homeTenantId: 'tenant-1',
      impersonatedTenantId: null,
      teamId: 'team-sales',
      email: 'atual@empresa.com.br',
      name: 'Usuário Atual',
      initials: 'UA',
      color: '#FA541C',
      isSuperAdmin: false,
      role,
    },
    loading: false,
    error: null,
    needsSetup: false,
    login: async () => undefined,
    logout: async () => undefined,
    setup: async () => undefined,
    retry: () => undefined,
  };

  render(
    <AuthContext.Provider value={auth}>
      <InviteMemberModal
        roles={roles}
        teams={teams}
        onClose={() => undefined}
        onSubmit={async () => { throw new Error('O convite não deve ser enviado durante a renderização.'); }}
      />
    </AuthContext.Provider>,
  );
  // O portal do Sheet monta direto em document.body; assertions rodam sobre o markup real.
  return document.body.innerHTML;
}

describe('InviteMemberModal', () => {
  it('oferece Dono e mantém os demais cargos para um usuário Dono', () => {
    const markup = renderInviteModal(4);

    for (const role of roles) {
      expect(markup).toMatch(new RegExp(`<option[^>]*value="${role.id}"[^>]*>${role.name}`));
    }
  });

  it('oculta Dono sem remover os demais cargos para um usuário não-Dono', () => {
    const markup = renderInviteModal(1);

    expect(markup).not.toMatch(/<option[^>]*value="role-owner"/);
    expect(markup).toMatch(/<option[^>]*value="role-seller"[^>]*>Vendedor\/SDR/);
    expect(markup).toMatch(/<option[^>]*value="role-manager"[^>]*>Gerente Comercial/);
  });
});
