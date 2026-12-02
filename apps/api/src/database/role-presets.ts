import { rolePresetMetadata, rolePresets, type RolePreset } from '@avantcrm/contracts';
import { eq } from 'drizzle-orm';
import { newId } from '../common/ids.js';
import type { AppDatabase } from './database.js';
import { roles } from './schema.js';

type RoleDatabase = Pick<AppDatabase, 'insert' | 'select'>;

export function ensureRolePresets(
  db: RoleDatabase,
  tenantId: string,
): Record<RolePreset, { id: string; created: boolean }> {
  const existingRoles = db.select({ id: roles.id, name: roles.name })
    .from(roles)
    .where(eq(roles.tenantId, tenantId))
    .all();
  const existingIds = new Map(existingRoles.map((role) => [role.name, role.id]));

  return Object.fromEntries(rolePresets.map((preset) => {
    const metadata = rolePresetMetadata[preset];
    const existingId = existingIds.get(metadata.name);
    const id = existingId ?? newId('role');

    if (!existingId) {
      db.insert(roles).values({
        id,
        tenantId,
        name: metadata.name,
        level: metadata.level,
        dataScope: metadata.dataScope,
        permissions: [...metadata.permissions],
      }).run();
    }

    return [preset, { id, created: !existingId }];
  })) as Record<RolePreset, { id: string; created: boolean }>;
}
