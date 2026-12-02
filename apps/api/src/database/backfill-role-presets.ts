import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createDatabase, type AppDatabase } from './database.js';
import { ensureRolePresets } from './role-presets.js';
import { tenants } from './schema.js';

export function backfillRolePresets(db: AppDatabase) {
  const tenantIds = db.select({ id: tenants.id }).from(tenants).all();

  return db.transaction((tx) => tenantIds.map(({ id }) => ({
    tenantId: id,
    roles: ensureRolePresets(tx, id),
  })));
}

function run(): void {
  const db = createDatabase();
  try {
    const results = backfillRolePresets(db);
    let createdTotal = 0;
    let preservedTotal = 0;

    for (const result of results) {
      const roleResults = Object.values(result.roles);
      const created = roleResults.filter((role) => role.created).length;
      const preserved = roleResults.length - created;
      createdTotal += created;
      preservedTotal += preserved;
      console.log(`[role-presets] tenant ${result.tenantId}: ${created} criado(s), ${preserved} preservado(s).`);
    }

    console.log(`[role-presets] concluído: ${results.length} tenant(s), ${createdTotal} cargo(s) criado(s), ${preservedTotal} preservado(s).`);
  } finally {
    db.$client.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  run();
}
