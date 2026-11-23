import type { UserDto } from '@avantcrm/contracts';
import { sql, type SQL, type SQLWrapper } from 'drizzle-orm';

export function scopeCondition(actor: UserDto, ownerId: SQLWrapper): SQL {
  if (actor.role.dataScope === 'ALL') return sql`1 = 1`;
  if (actor.role.dataScope === 'OWN') return sql`${ownerId} = ${actor.id}`;
  return sql`(
    ${ownerId} = ${actor.id}
    OR EXISTS (
      SELECT 1 FROM users AS scope_owner
      INNER JOIN roles AS scope_role
        ON scope_role.id = scope_owner.role_id
        AND scope_role.tenant_id = scope_owner.tenant_id
      WHERE scope_owner.id = ${ownerId}
        AND scope_owner.tenant_id = ${actor.tenantId}
        AND scope_owner.team_id = ${actor.teamId}
        AND scope_role.level < ${actor.role.level}
    )
  )`;
}
