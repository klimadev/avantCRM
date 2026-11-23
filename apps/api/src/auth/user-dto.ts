import type { UserDto } from '@avantcrm/contracts';
import type { roles, users } from '../database/schema.js';

type UserRow = typeof users.$inferSelect;
type RoleRow = typeof roles.$inferSelect;

export function toUserDto(user: UserRow, role: RoleRow, impersonatedTenantId: string | null = null): UserDto {
  return {
    id: user.id,
    tenantId: impersonatedTenantId ?? user.tenantId,
    homeTenantId: user.tenantId,
    impersonatedTenantId,
    teamId: user.teamId,
    email: user.email,
    name: user.name,
    initials: user.initials,
    color: user.color,
    isSuperAdmin: user.isSuperAdmin,
    role: {
      id: role.id,
      name: role.name,
      level: role.level,
      dataScope: role.dataScope,
      permissions: role.permissions,
    },
  };
}
