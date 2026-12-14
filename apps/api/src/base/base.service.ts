import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  type CompanyDto,
  type CreateCompanyInput,
  type CreateProductInput,
  type ProductDto,
  type UpdateCompanyInput,
  type UpdateProductInput,
  type UserDto,
} from '@avantcrm/contracts';
import { and, asc, desc, eq } from 'drizzle-orm';
import { requirePermission } from '../common/authorization.js';
import { assertUniqueDocument, formatDocument, getDocumentValue, normalizeDocument } from '../common/document.utils.js';
import { newId } from '../common/ids.js';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { companies, contacts, deals, products, stages, users } from '../database/schema.js';
import { scopeCondition } from '../crm/data-scope.js';

export type ExportEntity = 'contacts' | 'deals';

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
        documentType: company.documentType,
        cnpj: company.cnpj,
        cpf: company.cpf,
        segment: company.segment,
      }));
  }

  async createCompany(actor: UserDto, input: CreateCompanyInput): Promise<CompanyDto> {
    requirePermission(actor, 'vendas.create');
    const { type, digits } = normalizeDocument(input.document.value);
    return this.db.transaction((tx) => {
      assertUniqueDocument(tx, actor.tenantId, type, digits);
      const company = {
        id: newId('company'),
        tenantId: actor.tenantId,
        razao: input.razao,
        documentType: type,
        cnpj: type === 'CNPJ' ? digits : null,
        cpf: type === 'CPF' ? digits : null,
        segment: input.segment,
      };
      tx.insert(companies).values(company).run();
      return {
        id: company.id,
        razao: company.razao,
        documentType: company.documentType,
        cnpj: company.cnpj,
        cpf: company.cpf,
        segment: company.segment,
      };
    });
  }

  async updateCompany(actor: UserDto, id: string, input: UpdateCompanyInput): Promise<CompanyDto> {
    requirePermission(actor, 'vendas.create');
    let docType: 'CNPJ' | 'CPF' | undefined;
    let docDigits: string | undefined;
    if (input.document !== undefined) {
      const normalized = normalizeDocument(input.document.value);
      docType = normalized.type;
      docDigits = normalized.digits;
    }
    return this.db.transaction((tx) => {
      const existing = tx.select()
        .from(companies)
        .where(and(eq(companies.id, id), eq(companies.tenantId, actor.tenantId)))
        .get();
      if (!existing) {
        throw new NotFoundException({ statusCode: 404, message: 'Empresa não encontrada' });
      }
      if (docType !== undefined && docDigits !== undefined) {
        assertUniqueDocument(tx, actor.tenantId, docType, docDigits, id);
      }

      const newDocumentType = docType ?? existing.documentType;
      const updated: CompanyDto = {
        id: existing.id,
        razao: input.razao ?? existing.razao,
        documentType: newDocumentType,
        cnpj: newDocumentType === 'CNPJ' ? (docDigits ?? existing.cnpj) : (newDocumentType === 'CPF' ? null : existing.cnpj),
        cpf: newDocumentType === 'CPF' ? (docDigits ?? existing.cpf) : (newDocumentType === 'CNPJ' ? null : existing.cpf),
        segment: input.segment ?? existing.segment,
      };
      tx.update(companies)
        .set(updated)
        .where(and(eq(companies.id, id), eq(companies.tenantId, actor.tenantId)))
        .run();
      return updated;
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
      active: input.active ?? true,
    };
    this.db.insert(products).values(product).run();
    return product;
  }

  updateProduct(actor: UserDto, id: string, input: UpdateProductInput): ProductDto {
    requirePermission(actor, 'vendas.create');
    const existing = this.db.select().from(products).where(and(eq(products.id, id), eq(products.tenantId, actor.tenantId))).get();
    if (!existing) {
      throw new NotFoundException({ statusCode: 404, message: 'Produto não encontrado' });
    }
    const updated = {
      name: input.name ?? existing.name,
      priceCents: input.priceCents ?? existing.priceCents,
      active: input.active ?? existing.active,
    };
    this.db.update(products).set(updated).where(and(eq(products.id, id), eq(products.tenantId, actor.tenantId))).run();
    return { id: existing.id, ...updated };
  }

  exportCsv(actor: UserDto, entity: ExportEntity): { content: string; filename: string } {
    requirePermission(actor, 'vendas.exportCsv');
    if (entity === 'contacts') {
      const rows = this.db.select({ contact: contacts, company: companies, ownerName: users.name })
        .from(contacts)
        .leftJoin(companies, and(
          eq(contacts.companyPjId, companies.id),
          eq(contacts.tenantId, companies.tenantId),
        ))
        .innerJoin(users, and(eq(contacts.ownerId, users.id), eq(contacts.tenantId, users.tenantId)))
        .where(and(eq(contacts.tenantId, actor.tenantId), scopeCondition(actor, contacts.ownerId)))
        .orderBy(asc(contacts.name))
        .all();
      const lines = [
        ['nome', 'email', 'telefone', 'tipo', 'empresa', 'responsável', 'documento_tipo', 'documento', 'empresa_documento'],
        ...rows.map((row) => [
          row.contact.name,
          row.contact.email,
          row.contact.phone,
          row.contact.type,
          row.company?.razao ?? '',
          row.ownerName,
          row.contact.documentType ?? '',
          row.contact.documentType && (row.contact.documentType === 'CNPJ' ? row.contact.cnpj : row.contact.cpf)
            ? formatDocument(row.contact.documentType, (row.contact.documentType === 'CNPJ' ? row.contact.cnpj : row.contact.cpf)!)
            : '',
          row.company?.documentType && getDocumentValue(row.company)
            ? formatDocument(row.company.documentType, getDocumentValue(row.company)!)
            : '',
        ]),
      ];
      return { content: this.toCsv(lines), filename: 'contatos.csv' };
    }
    const rows = this.db.select({ deal: deals, stageName: stages.name, companyName: companies.razao, contactName: contacts.name, ownerName: users.name })
      .from(deals)
      .innerJoin(stages, and(eq(deals.stageId, stages.id), eq(deals.tenantId, stages.tenantId)))
      .innerJoin(contacts, and(eq(deals.contactId, contacts.id), eq(deals.tenantId, contacts.tenantId)))
      .leftJoin(companies, and(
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
        row.companyName ?? row.contactName ?? '',
        row.contactName,
        row.ownerName,
        row.deal.createdAt,
      ]),
    ];
    return { content: this.toCsv(lines), filename: 'negocios.csv' };
  }

  private toCsv(rows: string[][]): string {
    return `\uFEFF${rows.map((row) => row.map((value) => this.csvCell(value)).join(',')).join('\r\n')}`;
  }

  private csvCell(value: string): string {
    const safe = /^[\s\p{Cc}]*[=+\-@]/u.test(value) ? `'${value}` : value;
    return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  }
}