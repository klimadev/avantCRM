import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { ContactDto, ContactProfileDto, CreateContactInput, UserDto } from '@avantcrm/contracts';
import { and, asc, eq } from 'drizzle-orm';
import { requirePermission } from '../common/authorization.js';
import { newId } from '../common/ids.js';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { companies, contacts } from '../database/schema.js';
import { toContactDto } from './contact.mapper.js';
import { scopeCondition } from './data-scope.js';
import { DealsService } from './deals.service.js';

@Injectable()
export class ContactsService {
  constructor(
    @Inject(DATABASE) private readonly db: AppDatabase,
    private readonly deals: DealsService,
  ) {}

  list(actor: UserDto): ContactDto[] {
    return this.db.select({ contact: contacts, company: companies })
      .from(contacts)
      .innerJoin(companies, and(
        eq(contacts.companyPjId, companies.id),
        eq(contacts.tenantId, companies.tenantId),
      ))
      .where(and(eq(contacts.tenantId, actor.tenantId), scopeCondition(actor, contacts.ownerId)))
      .orderBy(asc(contacts.name))
      .all()
      .map((row) => toContactDto(row.contact, row.company));
  }

  create(actor: UserDto, input: CreateContactInput): ContactDto {
    requirePermission(actor, 'vendas.create');
    const company = this.db.select().from(companies)
      .where(and(eq(companies.id, input.companyPjId), eq(companies.tenantId, actor.tenantId)))
      .get();
    if (!company) throw new BadRequestException({ statusCode: 400, message: 'Empresa PJ inválida' });

    const contact = {
      id: newId('contact'),
      tenantId: actor.tenantId,
      companyPjId: company.id,
      ownerId: actor.id,
      name: input.name,
      roleTitle: input.roleTitle,
      email: input.email,
      phone: input.phone,
      type: input.type,
    };
    this.db.insert(contacts).values(contact).run();
    return toContactDto(contact, company);
  }

  profile(actor: UserDto, id: string): ContactProfileDto {
    const row = this.db.select({ contact: contacts, company: companies })
      .from(contacts)
      .innerJoin(companies, and(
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
      contact: toContactDto(row.contact, row.company),
      deals,
      totalCents: deals.reduce((total, deal) => total + deal.valueCents, 0),
    };
  }
}
