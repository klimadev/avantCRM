import { updateCompanySchema, type UserDto } from '@avantcrm/contracts';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BaseService } from '../src/base/base.service.js';
import { createDatabase, type AppDatabase } from '../src/database/database.js';
import { companies, tenants } from '../src/database/schema.js';

const NOW = '2026-12-01T12:00:00.000Z';

function actor(tenantId = 'tenant-a'): UserDto {
  return {
    id: 'actor',
    tenantId,
    homeTenantId: tenantId,
    impersonatedTenantId: null,
    teamId: 'team',
    email: 'ator@example.com',
    name: 'Ator Teste',
    initials: 'AT',
    color: '#000000',
    isSuperAdmin: false,
    role: { id: 'role', name: 'Dono', level: 4, dataScope: 'ALL', permissions: ['vendas.create'] },
  };
}

describe('Empresas PJ', () => {
  let db: AppDatabase;
  let service: BaseService;

  beforeEach(() => {
    db = createDatabase(':memory:');
    db.insert(tenants).values([
      { id: 'tenant-a', name: 'Tenant A', createdAt: NOW },
      { id: 'tenant-b', name: 'Tenant B', createdAt: NOW },
    ]).run();
    db.insert(companies).values([
      { id: 'a-company', tenantId: 'tenant-a', razao: 'Empresa A', cnpj: '14.220.910/0001-42', segment: 'Logística' },
      { id: 'a-other', tenantId: 'tenant-a', razao: 'Outra A', cnpj: '19.004.772/0001-05', segment: 'Varejo' },
      { id: 'b-company', tenantId: 'tenant-b', razao: 'Empresa B', cnpj: '42.118.730/0001-60', segment: 'Serviços' },
    ]).run();
    service = new BaseService(db);
  });

  afterEach(() => db.$client.close());

  it('PATCH mapeia os campos, normaliza o CNPJ e persiste a empresa', () => {
    const input = updateCompanySchema.parse({
      razaoSocial: 'Empresa A Atualizada',
      cnpj: '11.222.333/0001-81',
      segmento: 'Tecnologia',
    });
    const result = service.updateCompany(actor(), 'a-company', input);

    expect(result).toEqual({
      id: 'a-company',
      razao: 'Empresa A Atualizada',
      cnpj: '11222333000181',
      segment: 'Tecnologia',
    });
    expect(db.select().from(companies).where(eq(companies.id, 'a-company')).get()).toMatchObject({
      tenantId: 'tenant-a',
      razao: 'Empresa A Atualizada',
      cnpj: '11222333000181',
      segment: 'Tecnologia',
    });
  });

  it('PATCH responde 404 para empresa inexistente ou de outro tenant sem alterá-la', () => {
    for (const id of ['inexistente', 'b-company']) {
      expect(() => service.updateCompany(actor(), id, { razao: 'Alteração indevida' }))
        .toThrow(NotFoundException);
    }

    expect(db.select().from(companies).where(eq(companies.id, 'b-company')).get()).toMatchObject({
      tenantId: 'tenant-b',
      razao: 'Empresa B',
      cnpj: '42.118.730/0001-60',
    });
  });

  it('create e PATCH rejeitam duplicidade normalizada, inclusive com máscara', () => {
    expect(() => service.createCompany(actor(), {
      razao: 'Duplicada',
      cnpj: '14220910000142',
      segment: 'Comércio',
    })).toThrow(ConflictException);

    expect(() => service.updateCompany(actor(), 'a-other', {
      cnpj: '14.220.910/0001-42',
    })).toThrow(ConflictException);
  });

  it('PATCH permite auto-update idempotente com outra formatação do mesmo CNPJ', () => {
    const result = service.updateCompany(actor(), 'a-company', { cnpj: '14220910000142' });

    expect(result.cnpj).toBe('14220910000142');
    expect(service.updateCompany(actor(), 'a-company', { cnpj: '14.220.910/0001-42' })).toEqual(result);
  });

  it('create normaliza e permite o mesmo CNPJ em tenants diferentes', () => {
    const created = service.createCompany(actor('tenant-b'), {
      razao: 'Empresa B com CNPJ compartilhado',
      cnpj: '14.220.910/0001-42',
      segment: 'Logística',
    });

    expect(created.cnpj).toBe('14220910000142');
    expect(db.select().from(companies).where(eq(companies.id, created.id)).get()).toMatchObject({
      tenantId: 'tenant-b',
      cnpj: '14220910000142',
    });
    expect(db.select().from(companies).where(eq(companies.id, 'a-company')).get()!.tenantId).toBe('tenant-a');
  });
});
