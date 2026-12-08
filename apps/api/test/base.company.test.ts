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
      { id: 'tenant-a', name: 'Tenant A', createdAt: NOW, documentType: 'CNPJ', cnpj: null, cpf: null },
      { id: 'tenant-b', name: 'Tenant B', createdAt: NOW, documentType: 'CNPJ', cnpj: null, cpf: null },
    ]).run();
    db.insert(companies).values([
      { id: 'a-company', tenantId: 'tenant-a', razao: 'Empresa A', documentType: 'CNPJ', cnpj: '14220910000142', cpf: null, segment: 'Logística' },
      { id: 'a-other', tenantId: 'tenant-a', razao: 'Outra A', documentType: 'CNPJ', cnpj: '19004772000105', cpf: null, segment: 'Varejo' },
      { id: 'b-company', tenantId: 'tenant-b', razao: 'Empresa B', documentType: 'CNPJ', cnpj: '42118730000160', cpf: null, segment: 'Serviços' },
    ]).run();
    service = new BaseService(db);
  });

  afterEach(() => db.$client.close());

  it('PATCH mapeia os campos, normaliza o CNPJ e persiste a empresa', async () => {
    const input = updateCompanySchema.parse({
      razaoSocial: 'Empresa A Atualizada',
      document: { type: 'CNPJ', value: '11.222.333/0001-81' },
      segmento: 'Tecnologia',
    });
    const result = await service.updateCompany(actor(), 'a-company', input);

    expect(result).toEqual({
      id: 'a-company',
      razao: 'Empresa A Atualizada',
      documentType: 'CNPJ',
      cnpj: '11222333000181',
      cpf: null,
      segment: 'Tecnologia',
    });
    expect(db.select().from(companies).where(eq(companies.id, 'a-company')).get()).toMatchObject({
      tenantId: 'tenant-a',
      razao: 'Empresa A Atualizada',
      documentType: 'CNPJ',
      cnpj: '11222333000181',
      cpf: null,
      segment: 'Tecnologia',
    });
  });

  it('PATCH responde 404 para empresa inexistente ou de outro tenant sem alterá-la', async () => {
    for (const id of ['inexistente', 'b-company']) {
      await expect(service.updateCompany(actor(), id, { razao: 'Alteração indevida' }))
        .rejects.toThrow(NotFoundException);
    }

    expect(db.select().from(companies).where(eq(companies.id, 'b-company')).get()).toMatchObject({
      tenantId: 'tenant-b',
      razao: 'Empresa B',
      documentType: 'CNPJ',
      cnpj: '42118730000160',
      cpf: null,
      segment: 'Serviços',
    });
  });

  it('create e PATCH rejeitam duplicidade normalizada, inclusive com máscara', async () => {
    await expect(service.createCompany(actor(), {
      razao: 'Duplicada',
      document: { type: 'CNPJ', value: '14220910000142' },
      segment: 'Comércio',
    })).rejects.toThrow(ConflictException);

    await expect(service.updateCompany(actor(), 'a-other', {
      document: { type: 'CNPJ', value: '14.220.910/0001-42' },
    })).rejects.toThrow(ConflictException);
  });

  it('PATCH permite auto-update idempotente com outra formatação do mesmo CNPJ', async () => {
    const result = await service.updateCompany(actor(), 'a-company', { document: { type: 'CNPJ', value: '14220910000142' } });

    expect(result.cnpj).toBe('14220910000142');
    expect(await service.updateCompany(actor(), 'a-company', { document: { type: 'CNPJ', value: '14.220.910/0001-42' } })).toEqual(result);
  });

  it('create normaliza e permite o mesmo CNPJ em tenants diferentes', async () => {
    const created = await service.createCompany(actor('tenant-b'), {
      razao: 'Empresa B com CNPJ compartilhado',
      document: { type: 'CNPJ', value: '14.220.910/0001-42' },
      segment: 'Logística',
    });

    expect(created.cnpj).toBe('14220910000142');
    expect(db.select().from(companies).where(eq(companies.id, created.id)).get()).toMatchObject({
      tenantId: 'tenant-b',
      documentType: 'CNPJ',
      cnpj: '14220910000142',
      cpf: null,
    });
    expect(db.select().from(companies).where(eq(companies.id, 'a-company')).get()!.tenantId).toBe('tenant-a');
  });
});
