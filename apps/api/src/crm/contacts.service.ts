import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { ContactDto, ContactProfileDto, CreateContactInput, UserDto } from '@avantcrm/contracts';
import { and, asc, eq } from 'drizzle-orm';
import { requirePermission } from '../common/authorization.js';
import { newId } from '../common/ids.js';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { companies, contacts, users } from '../database/schema.js';
import { toContactDto } from './contact.mapper.js';
import { scopeCondition } from './data-scope.js';
import { DealsService } from './deals.service.js';
import { assertUniqueContactDocument, assertUniqueDocument, normalizeDocument } from '../common/document.utils.js';
@Injectable()
export class ContactsService {
  constructor(
    @Inject(DATABASE) private readonly db: AppDatabase,
    private readonly deals: DealsService,
  ) {}

  async list(actor: UserDto): Promise<ContactDto[]> {
    const rows = this.db.select({ contact: contacts, company: companies })
      .from(contacts)
      .leftJoin(companies, and(
        eq(contacts.companyPjId, companies.id),
        eq(contacts.tenantId, companies.tenantId),
      ))
      .where(and(eq(contacts.tenantId, actor.tenantId), scopeCondition(actor, contacts.ownerId)))
      .orderBy(asc(contacts.name))
      .all();

    return rows.map((row) => toContactDto(row.contact, row.company ?? null, this.ownerName(actor, row.contact.ownerId)));
  }

  async create(actor: UserDto, input: CreateContactInput): Promise<ContactDto> {
    requirePermission(actor, 'vendas.create');

    let company: typeof companies.$inferSelect | undefined;
    let documentType: 'CNPJ' | 'CPF' | null = null;
    let cnpj: string | null = null;
    let cpf: string | null = null;
    if (input.companyPjId) {
      company = this.db.select().from(companies)
        .where(and(eq(companies.id, input.companyPjId), eq(companies.tenantId, actor.tenantId)))
        .get();
      if (!company) throw new BadRequestException({ statusCode: 400, message: 'Empresa inválida' });
    }

    if (input.document !== undefined) {
      const normalized = normalizeDocument(input.document.value);
      documentType = normalized.type;
      if (normalized.type === 'CNPJ') {
        cnpj = normalized.digits;
        if (!input.companyPjId) {
          throw new BadRequestException({ statusCode: 400, message: 'companyPjId é obrigatório para contato com CNPJ' });
        }
      } else {
        cpf = normalized.digits;
      }
      // (1) mesmo documento já usado por outro contato deste tenant
      assertUniqueContactDocument(this.db, actor.tenantId, normalized.type, normalized.digits);
      // (2) mesmo documento já cadastrado como empresa deste tenant,
      //     exceto a empresa à qual o contato está sendo vinculado
      assertUniqueDocument(this.db, actor.tenantId, normalized.type, normalized.digits, input.companyPjId ?? undefined);
    }
    const contact = {
      id: newId('contact'),
      tenantId: actor.tenantId,
      companyPjId: company?.id ?? null,
      ownerId: actor.id,
      name: input.name,
      roleTitle: input.roleTitle,
      email: input.email,
      phone: input.phone,
      type: input.type,
      documentType,
      cnpj,
      cpf,
    };
    this.db.insert(contacts).values(contact).run();

    return toContactDto(contact, company ?? null, this.ownerName(actor, contact.ownerId));
  }

  async profile(actor: UserDto, id: string): Promise<ContactProfileDto> {
    const row = this.db.select({ contact: contacts, company: companies })
      .from(contacts)
      .leftJoin(companies, and(
        eq(contacts.companyPjId, companies.id),
        eq(contacts.tenantId, companies.tenantId),
      ))
      .where(and(
        eq(contacts.id, id),
        eq(contacts.tenantId, actor.tenantId),
        scopeCondition(actor, contacts.ownerId),
      ))
      .get();
    if (!row) throw new NotFoundException({ statusCode: 404, message: 'Contato não encontrado' });
    const deals = this.deals.listByContact(actor, id);
    return {
      contact: toContactDto(row.contact, row.company ?? null, this.ownerName(actor, row.contact.ownerId)),
      deals,
      totalCents: deals.reduce((total, deal) => total + deal.valueCents, 0),
    };
  }

  private ownerName(actor: UserDto, ownerId: string): string | null {
    const owner = this.db.select({ name: users.name })
      .from(users)
      .where(and(eq(users.id, ownerId), eq(users.tenantId, actor.tenantId)))
      .get();
    return owner?.name?.trim() ? owner.name.trim() : null;
  }
}