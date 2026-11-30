import type { UserDto } from '@avantcrm/contracts';
import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { and, count, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { toUserDto } from '../src/auth/user-dto.js';
import { createDatabase, type AppDatabase } from '../src/database/database.js';
import { roles, users } from '../src/database/schema.js';
import { seedDatabase } from '../src/database/seed.js';
import { AuditService } from '../src/common/audit.service.js';
import { AuthService } from '../src/auth/auth.service.js';
import { PlatformService } from '../src/platform/platform.service.js';

describe('Designação de superadmins (PATCH /api/platform/users/:id/super-admin)', () => {
  let db: AppDatabase;
  let platform: PlatformService;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await seedDatabase(db);
    const audit = new AuditService(db);
    platform = new PlatformService(db, audit, new AuthService(db, audit));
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

  function isSuperAdmin(userId: string): boolean {
    return !!db.select({ isSuperAdmin: users.isSuperAdmin }).from(users).where(eq(users.id, userId)).get()?.isSuperAdmin;
  }

  function superAdminCount(): number {
    return db.select({ value: count() }).from(users).where(eq(users.isSuperAdmin, true)).get()?.value ?? 0;
  }

  it('exige que o ator seja superadmin (403)', () => {
    const rafael = actor('m-rafael');
    expect(rafael.isSuperAdmin).toBe(false);

    let error: unknown;
    try {
      platform.toggleSuperAdmin(rafael, 'm-lucas', true);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(ForbiddenException);
    expect((error as ForbiddenException).getStatus()).toBe(403);
    expect(isSuperAdmin('m-lucas')).toBe(false);
  });

  it('não permite revogar o último superadmin (409)', () => {
    const carla = actor('m-carla');
    expect(superAdminCount()).toBe(1);

    let error: unknown;
    try {
      platform.toggleSuperAdmin(carla, 'm-carla', false);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getStatus()).toBe(409);
    expect(superAdminCount()).toBe(1);
    expect(isSuperAdmin('m-carla')).toBe(true);
  });

  it('designa um superadmin com 200', () => {
    const carla = actor('m-carla');
    const updated = platform.toggleSuperAdmin(carla, 'm-lucas', true);

    expect(updated.isSuperAdmin).toBe(true);
    expect(isSuperAdmin('m-lucas')).toBe(true);
    expect(superAdminCount()).toBe(2);
  });

  it('revoga um superadmin quando ainda resta outro (200)', () => {
    const carla = actor('m-carla');
    platform.toggleSuperAdmin(carla, 'm-lucas', true);
    expect(superAdminCount()).toBe(2);

    const updated = platform.toggleSuperAdmin(carla, 'm-carla', false);

    expect(updated.isSuperAdmin).toBe(false);
    expect(isSuperAdmin('m-carla')).toBe(false);
    expect(isSuperAdmin('m-lucas')).toBe(true);
    expect(superAdminCount()).toBe(1);
  });

  it('não permite revogar o último superadmin restante (409)', () => {
    const carla = actor('m-carla');
    platform.toggleSuperAdmin(carla, 'm-lucas', true);
    platform.toggleSuperAdmin(carla, 'm-carla', false); // resta apenas m-lucas
    expect(superAdminCount()).toBe(1);
    expect(isSuperAdmin('m-carla')).toBe(false);

    let error: unknown;
    try {
      platform.toggleSuperAdmin(actor('m-lucas'), 'm-lucas', false); // auto-revogação do último
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getStatus()).toBe(409);
    expect(superAdminCount()).toBe(1);
    expect(isSuperAdmin('m-lucas')).toBe(true);
  });

  it('retorna 404 para usuário inexistente', () => {
    const carla = actor('m-carla');

    let error: unknown;
    try {
      platform.toggleSuperAdmin(carla, 'usuario-inexistente', true);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(NotFoundException);
    expect((error as NotFoundException).getStatus()).toBe(404);
  });

  it('ativar um usuário que já é superadmin é idempotente (200)', () => {
    const carla = actor('m-carla');
    const updated = platform.toggleSuperAdmin(carla, 'm-carla', true);

    expect(updated.isSuperAdmin).toBe(true);
    expect(superAdminCount()).toBe(1);
  });
});
