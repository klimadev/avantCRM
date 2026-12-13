import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { UserDto } from '@avantcrm/contracts';
import { toUserDto } from '../src/auth/user-dto.js';
import { ContactsService } from '../src/crm/contacts.service.js';
import { DealsService } from '../src/crm/deals.service.js';
import { QuotaService } from '../src/common/quota.service.js';
import { createDatabase, type AppDatabase } from '../src/database/database.js';
import { contacts, roles, users } from '../src/database/schema.js';
import { seedDatabase } from '../src/database/seed.js';

describe('ContactsService ownerName', () => {
  let db: AppDatabase;
  let service: ContactsService;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await seedDatabase(db);
    service = new ContactsService(db, new DealsService(db, new QuotaService(db)));
  });

  afterEach(() => {
    db.$client.close();
  });

  function actor(userId: string): UserDto {
    const row = db.select({ user: users, role: roles })
      .from(users)
      .innerJoin(roles, and(eq(users.roleId, roles.id), eq(users.tenantId, roles.tenantId)))
      .where(eq(users.id, userId))
      .get();
    if (!row) throw new Error(`Usuário de teste não encontrado: ${userId}`);
    return toUserDto(row.user, row.role);
  }

  it('expõe ownerName do dono nomeado no mesmo tenant (list e profile)', async () => {
    const carla = actor('m-carla');
    const listed = await service.list(carla);
    expect(listed.length).toBeGreaterThan(0);
    for (const contact of listed) {
      expect(typeof contact.ownerName).toBe('string');
      expect(contact.ownerName?.trim().length).toBeGreaterThan(0);
    }
    const first = listed[0]!;
    const owner = db.select({ name: users.name }).from(users).where(eq(users.id, first.ownerId)).get();
    expect(first.ownerName).toBe(owner?.name);

    const profile = await service.profile(carla, first.id);
    expect(profile.contact.ownerName).toBe(owner?.name);
  });

  it('retorna ownerName null quando o dono não existe mais no tenant', async () => {
    const carla = actor('m-carla');
    const orphan = db.select().from(contacts).where(eq(contacts.id, 'c-101')).get()
      ?? db.select().from(contacts).where(eq(contacts.tenantId, carla.tenantId)).get();
    if (!orphan) throw new Error('Contato de seed não encontrado');
    db.$client.pragma('foreign_keys = OFF');
    db.delete(users).where(eq(users.id, orphan.ownerId)).run();
    db.$client.pragma('foreign_keys = ON');
    const listed = (await service.list(carla)).find((contact) => contact.id === orphan.id);
    expect(listed?.ownerName).toBeNull();
  });
});
