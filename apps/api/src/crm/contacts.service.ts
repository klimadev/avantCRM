import { Inject, Injectable } from '@nestjs/common';
import type { ContactDto, UserDto } from '@avantcrm/contracts';
import { and, asc, eq } from 'drizzle-orm';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { companies, contacts } from '../database/schema.js';
import { toContactDto } from './contact.mapper.js';
import { scopeCondition } from './data-scope.js';

@Injectable()
export class ContactsService {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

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
}
