import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BadRequestException, ConflictException } from '@nestjs/common';
import type { UserDto } from '@avantcrm/contracts';
import { toUserDto } from '../src/auth/user-dto.js';
import { ContactsService } from '../src/crm/contacts.service.js';
import { DealsService } from '../src/crm/deals.service.js';
import { QuotaService } from '../src/common/quota.service.js';
import { createDatabase, type AppDatabase } from '../src/database/database.js';
import { companies, roles, users } from '../src/database/schema.js';
import { seedDatabase } from '../src/database/seed.js';

describe('ContactsService PF/PJ/vinculada', () => {
  let db: AppDatabase;
  let service: ContactsService;
  let actor: UserDto;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await seedDatabase(db);
    service = new ContactsService(db, new DealsService(db, new QuotaService(db)));
    const row = db.select({ user: users, role: roles })
      .from(users)
      .innerJoin(roles, and(eq(users.roleId, roles.id), eq(users.tenantId, roles.tenantId)))
      .where(eq(users.id, 'm-lucas'))
      .get();
    if (!row) throw new Error('Usuário de teste não encontrado: m-lucas');
    actor = toUserDto(row.user, row.role);
  });

  afterEach(() => {
    db.$client.close();
  });

  it('cria PF sem empresa e sem documento: DTO com company null', async () => {
    const contact = await service.create(actor, {
      name: 'Ana Silva',
      roleTitle: 'Analista',
      email: 'ana@example.com',
      phone: '(11) 99999-0000',
      type: 'Lead',
    });

    expect(contact.company).toBeNull();
    expect(contact.companyPjId).toBeNull();
    expect(contact.documentType).toBeNull();
    expect(contact.cpf).toBeNull();
    expect(contact.cnpj).toBeNull();

    const listed = await service.list(actor);
    const fromList = listed.find((c) => c.id === contact.id);
    expect(fromList).toBeDefined();
    expect(fromList!.company).toBeNull();
    expect(fromList!.companyPjId).toBeNull();

    const profile = await service.profile(actor, contact.id);
    expect(profile.contact.company).toBeNull();
    expect(profile.contact.companyPjId).toBeNull();
  });

  it('cria PF vinculada a empresa com CPF', async () => {
    const contact = await service.create(actor, {
      name: 'Carlos Souza',
      roleTitle: 'Gerente',
      email: 'carlos@example.com',
      phone: '(11) 98888-1111',
      type: 'Cliente',
      document: { type: 'CPF', value: '111.444.777-35' },
      companyPjId: 'pj-1',
    });

    expect(contact.companyPjId).toBe('pj-1');
    expect(contact.company?.id).toBe('pj-1');
    expect(contact.company?.razao).toBe('Alpha Logística Ltda');
    expect(contact.company?.cnpj).toBe('14.220.910/0001-42');
    expect(contact.cpf).toBe('11144477735');

    const profile = await service.profile(actor, contact.id);
    expect(profile.contact.company?.id).toBe('pj-1');
  });

  it('cria PJ com CNPJ e companyPjId existente', async () => {
    const contact = await service.create(actor, {
      name: 'Acme Contato',
      roleTitle: 'Contato PJ',
      email: 'acme@example.com',
      phone: '(11) 97777-2222',
      type: 'Lead',
      document: { type: 'CNPJ', value: '14.220.910/0001-42' },
      companyPjId: 'pj-1',
    });

    expect(contact.companyPjId).toBe('pj-1');
    expect(contact.company?.id).toBe('pj-1');
    expect(contact.cnpj).toBe('14220910000142');
  });

  it('rejeita CNPJ sem companyPjId', async () => {
    await expect(service.create(actor, {
      name: 'Empresa X',
      roleTitle: 'Contato',
      email: 'empresa-x@example.com',
      phone: '(11) 96666-3333',
      type: 'Lead',
      document: { type: 'CNPJ', value: '14.220.910/0001-42' },
    })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejeita companyPjId inexistente ou de outro tenant', async () => {
    await expect(service.create(actor, {
      name: 'Fulano',
      roleTitle: 'Contato',
      email: 'fulano@example.com',
      phone: '(11) 95555-4444',
      type: 'Lead',
      document: { type: 'CPF', value: '111.444.777-35' },
      companyPjId: 'nao-existe',
    })).rejects.toBeInstanceOf(BadRequestException);

    await expect(service.create(actor, {
      name: 'Beltrano',
      roleTitle: 'Contato',
      email: 'beltrano@example.com',
      phone: '(11) 94444-5555',
      type: 'Lead',
      document: { type: 'CPF', value: '111.444.777-35' },
      companyPjId: 'beta-pj-1',
    })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejeita CPF duplicado entre contatos do mesmo tenant', async () => {
    await service.create(actor, {
      name: 'Ana Silva',
      roleTitle: 'Analista',
      email: 'ana@example.com',
      phone: '(11) 99999-0000',
      type: 'Lead',
      document: { type: 'CPF', value: '111.444.777-35' },
    });
    await expect(service.create(actor, {
      name: 'Ana Duplicada',
      roleTitle: 'Analista',
      email: 'ana2@example.com',
      phone: '(11) 99999-0001',
      type: 'Lead',
      document: { type: 'CPF', value: '111.444.777-35' },
    })).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejeita CPF de contato já cadastrado como empresa no mesmo tenant', async () => {
    db.insert(companies).values({
      id: 'cpf-empresa-1',
      tenantId: actor.tenantId,
      razao: 'Autônomo CPF Ltda',
      documentType: 'CPF',
      cnpj: null,
      cpf: '11144477735',
      segment: 'Serviços',
    }).run();
    await expect(service.create(actor, {
      name: 'João Autônomo',
      roleTitle: 'Autônomo',
      email: 'joao@example.com',
      phone: '(11) 99999-0002',
      type: 'Lead',
      document: { type: 'CPF', value: '111.444.777-35' },
    })).rejects.toBeInstanceOf(ConflictException);
  });

  it('atualiza contato: campos, dono e documento do próprio contato sem conflito', async () => {
    const created = await service.create(actor, {
      name: 'Maria Teste',
      roleTitle: 'Analista',
      email: 'maria@example.com',
      phone: '(11) 99999-7777',
      type: 'Lead',
      document: { type: 'CPF', value: '529.982.247-25' },
    });
    const updated = await service.update(actor, created.id, {
      name: 'Maria Atualizada',
      type: 'Cliente',
      ownerId: 'm-carla',
      document: { type: 'CPF', value: '52998224725' },
    });
    expect(updated.name).toBe('Maria Atualizada');
    expect(updated.type).toBe('Cliente');
    expect(updated.ownerId).toBe('m-carla');
    expect(updated.cpf).toBe('52998224725');
  });

  it('atualiza rejeita documento de outro contato e dono inválido', async () => {
    const first = await service.create(actor, {
      name: 'Primeira',
      roleTitle: 'Analista',
      email: 'p@example.com',
      phone: '(11) 99999-8888',
      type: 'Lead',
      document: { type: 'CPF', value: '529.982.247-25' },
    });
    const second = await service.create(actor, {
      name: 'Segunda',
      roleTitle: 'Analista',
      email: 's@example.com',
      phone: '(11) 99999-8889',
      type: 'Lead',
    });
    await expect(service.update(actor, second.id, {
      document: { type: 'CPF', value: '529.982.247-25' },
    })).rejects.toBeInstanceOf(ConflictException);
    await expect(service.update(actor, first.id, { ownerId: 'nao-existe' }))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('exclui contato sem negócios; bloqueia com negócios vinculados', async () => {
    // m-lucas (seed) não tem vendas.archive: concede só para exercitar o delete.
    const remover: UserDto = { ...actor, role: { ...actor.role, permissions: [...actor.role.permissions, 'vendas.archive'] } };
    const created = await service.create(actor, {
      name: 'Para Excluir',
      roleTitle: 'Analista',
      email: 'e@example.com',
      phone: '(11) 99999-6666',
      type: 'Lead',
    });
    await expect(service.remove(actor, created.id)).rejects.toBeInstanceOf(Error);
    await service.remove(remover, created.id);
    expect((await service.list(actor)).some((c) => c.id === created.id)).toBe(false);

    await expect(service.remove(remover, 'c-1')).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.update(actor, 'contato-inexistente', { name: 'X' }))
      .rejects.toThrowError(/não encontrado/);
  });
});
