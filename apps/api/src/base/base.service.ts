import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  type CompanyDto,
  type CreateCompanyInput,
  type CreateProductInput,
  type ProductDto,
  type UpdateCompanyInput,
  type updateProductSchema,
  type UserDto,
} from '@avantcrm/contracts';
import { and, asc, desc, eq } from 'drizzle-orm';
import type { z } from 'zod';
import { requirePermission } from '../common/authorization.js';
import { newId } from '../common/ids.js';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { companies, contacts, deals, products, stages, users } from '../database/schema.js';
import { scopeCondition } from '../crm/data-scope.js';

export type ExportEntity = 'contacts' | 'deals';
export type UpdateProductInput = z.infer<typeof updateProductSchema>;

function normalizeCompanyCnpj(value: string): string {
  const cnpj = value.replace(/\D/g, '');
  if (!/^\d{14}$/.test(cnpj)) {
    throw new BadRequestException({ statusCode: 400, message: 'CNPJ deve conter 14 dígitos' });
  }
  return cnpj;
}

@Injectable()
export class BaseService {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  listCompanies(actor: UserDto): CompanyDto[] {
    return this.db.select()
      .from(companies)
      .where(eq(companies.tenantId, actor.tenantId))
      .orderBy(asc(companies.razao))
      .all()
      .map((company) => ({
        id: company.id,
        razao: company.razao,
        cnpj: company.cnpj,
        segment: company.segment,
      }));
  }

  createCompany(actor: UserDto, input: CreateCompanyInput): CompanyDto {
    requirePermission(actor, 'vendas.create');
    const cnpj = normalizeCompanyCnpj(input.cnpj);
    return this.db.transaction((tx) => {
      this.assertUniqueCnpj(tx, actor.tenantId, cnpj);
      const company = {
        id: newId('company'),
        tenantId: actor.tenantId,
        razao: input.razao,
        cnpj,
        segment: input.segment,
      };
      tx.insert(companies).values(company).run();
      return {
        id: company.id,
        razao: company.razao,
        cnpj: company.cnpj,
        segment: company.segment,
      };
    });
  }

  updateCompany(actor: UserDto, id: string, input: UpdateCompanyInput): CompanyDto {
    requirePermission(actor, 'vendas.create');
    const cnpj = input.cnpj === undefined ? undefined : normalizeCompanyCnpj(input.cnpj);
    return this.db.transaction((tx) => {
      const existing = tx.select()
        .from(companies)
        .where(and(eq(companies.id, id), eq(companies.tenantId, actor.tenantId)))
        .get();
      if (!existing) {
        throw new NotFoundException({ statusCode: 404, message: 'Empresa não encontrada' });
      }
      if (cnpj !== undefined) this.assertUniqueCnpj(tx, actor.tenantId, cnpj, id);

      const updated = {
        razao: input.razao ?? existing.razao,
        cnpj: cnpj ?? existing.cnpj,
        segment: input.segment ?? existing.segment,
      };
      tx.update(companies)
        .set(updated)
        .where(and(eq(companies.id, id), eq(companies.tenantId, actor.tenantId)))
        .run();
      return { id: existing.id, ...updated };
    });
  }

  listProducts(actor: UserDto): ProductDto[] {
    return this.db.select()
      .from(products)
      .where(eq(products.tenantId, actor.tenantId))
      .orderBy(desc(products.active), asc(products.name))
      .all()
      .map((product) => ({
        id: product.id,
        name: product.name,
        priceCents: product.priceCents,
        active: product.active,
      }));
  }

  createProduct(actor: UserDto, input: CreateProductInput): ProductDto {
    requirePermission(actor, 'vendas.create');
    const product = {
      id: newId('product'),
      tenantId: actor.tenantId,
      name: input.name,
      priceCents: input.priceCents,
      active: input.active,
    };
    this.db.insert(products).values(product).run();
    return {
      id: product.id,
      name: product.name,
      priceCents: product.priceCents,
      active: product.active,
    };
  }

  updateProduct(actor: UserDto, id: string, input: UpdateProductInput): ProductDto {
    requirePermission(actor, 'vendas.create');
    const existing = this.db.select()
      .from(products)
      .where(and(eq(products.id, id), eq(products.tenantId, actor.tenantId)))
      .get();
    if (!existing) {
      throw new NotFoundException({ statusCode: 404, message: 'Produto não encontrado' });
    }

    this.db.update(products)
      .set({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.priceCents !== undefined ? { priceCents: input.priceCents } : {}),
        ...(input.active !== undefined ? { active: input.active } : {}),
      })
      .where(and(eq(products.id, id), eq(products.tenantId, actor.tenantId)))
      .run();

    return {
      id: existing.id,
      name: input.name ?? existing.name,
      priceCents: input.priceCents ?? existing.priceCents,
      active: input.active ?? existing.active,
    };
  }

  exportCsv(actor: UserDto, entity: ExportEntity): { content: string; filename: string } {
    requirePermission(actor, 'vendas.exportCsv');
    if (entity === 'contacts') {
      const rows = this.db.select({ contact: contacts, company: companies, ownerName: users.name })
        .from(contacts)
        .innerJoin(companies, and(
          eq(contacts.companyPjId, companies.id),
          eq(contacts.tenantId, companies.tenantId),
        ))
        .innerJoin(users, and(eq(contacts.ownerId, users.id), eq(contacts.tenantId, users.tenantId)))
        .where(and(eq(contacts.tenantId, actor.tenantId), scopeCondition(actor, contacts.ownerId)))
        .orderBy(asc(contacts.name))
        .all();
      const lines = [
        ['nome', 'email', 'telefone', 'tipo', 'empresa', 'responsável'],
        ...rows.map((row) => [
          row.contact.name,
          row.contact.email,
          row.contact.phone,
          row.contact.type,
          row.company.razao,
          row.ownerName,
        ]),
      ];
      return { content: this.toCsv(lines), filename: 'contatos.csv' };
    }

    const rows = this.db.select({
      deal: deals,
      stageName: stages.name,
      contactName: contacts.name,
      companyName: companies.razao,
      ownerName: users.name,
    })
      .from(deals)
      .innerJoin(stages, and(eq(deals.stageId, stages.id), eq(deals.tenantId, stages.tenantId)))
      .innerJoin(contacts, and(eq(deals.contactId, contacts.id), eq(deals.tenantId, contacts.tenantId)))
      .innerJoin(companies, and(
        eq(contacts.companyPjId, companies.id),
        eq(contacts.tenantId, companies.tenantId),
      ))
      .innerJoin(users, and(eq(deals.ownerId, users.id), eq(deals.tenantId, users.tenantId)))
      .where(and(eq(deals.tenantId, actor.tenantId), scopeCondition(actor, deals.ownerId)))
      .orderBy(desc(deals.createdAt))
      .all();
    const lines = [
      ['id', 'título', 'etapa', 'status', 'valor_centavos', 'empresa', 'contato', 'responsável', 'criado_em'],
      ...rows.map((row) => [
        row.deal.id,
        row.deal.title,
        row.stageName,
        row.deal.status,
        String(row.deal.valueCents),
        row.companyName,
        row.contactName,
        row.ownerName,
        row.deal.createdAt,
      ]),
    ];
    return { content: this.toCsv(lines), filename: 'negocios.csv' };
  }

  private assertUniqueCnpj(
    db: Pick<AppDatabase, 'select'>,
    tenantId: string,
    cnpj: string,
    excludeId?: string,
  ): void {
    const rows = db.select({ id: companies.id, cnpj: companies.cnpj })
      .from(companies)
      .where(eq(companies.tenantId, tenantId))
      .all();
    if (rows.some((row) => row.id !== excludeId && row.cnpj.replace(/\D/g, '') === cnpj)) {
      throw new ConflictException({
        statusCode: 409,
        message: 'CNPJ já cadastrado neste tenant',
        code: 'CNPJ_CONFLICT',
      });
    }
  }

  private toCsv(rows: string[][]): string {
    return `\uFEFF${rows.map((row) => row.map((value) => this.csvCell(value)).join(',')).join('\r\n')}`;
  }

  private csvCell(value: string): string {
    const safe = /^[\s\p{Cc}]*[=+\-@]/u.test(value) ? `'${value}` : value;
    return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  }
}
