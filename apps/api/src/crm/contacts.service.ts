import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { ContactDto, ContactProfileDto, UserDto } from '@avantcrm/contracts';
import { and, asc, eq } from 'drizzle-orm';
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
