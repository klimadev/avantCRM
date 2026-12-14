import { Inject, Injectable } from '@nestjs/common';
import type { SearchResultDto, UserDto } from '@avantcrm/contracts';
import { and, asc, eq, or, sql, type SQLWrapper } from 'drizzle-orm';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { contacts, deals, funnels, tasks, users } from '../database/schema.js';
import { scopeCondition } from '../crm/data-scope.js';

function searchCondition(query: string, ...columns: SQLWrapper[]) {
  if (!query) return undefined;
  const pattern = `%${query.replace(/[\\%_]/g, '\\$&')}%`;
  return or(...columns.map((column) => sql`lower(${column}) LIKE ${pattern} ESCAPE '\\'`));
}

/** Texto (nome/título/email) OU documento (CPF/CNPJ por dígitos crus).
   Documento nulo não invalida a linha: opera em OR, não em AND. */
function matchFilter(text: SQLWrapper | undefined, ...docs: SQLWrapper[]): SQLWrapper | undefined {
  const all: SQLWrapper[] = [];
  if (text) all.push(text);
  all.push(...docs);
  if (!all.length) return undefined;
  return all.length === 1 ? all[0]! : or(...all);
}

@Injectable()
export class SearchService {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  command(actor: UserDto, query = ''): SearchResultDto[] {
    const results: SearchResultDto[] = [];
    const normalized = query.trim().toLowerCase();
    const digits = normalized.replace(/\D/g, '');

    const docFilters: SQLWrapper[] = [];
    if (digits.length >= 3) {
      const docPattern = `%${digits}%`;
      docFilters.push(
        sql`${contacts.cpf} LIKE ${docPattern} ESCAPE '\\'`,
        sql`${contacts.cnpj} LIKE ${docPattern} ESCAPE '\\'`,
      );
    }

    const dealRows = this.db.select({ deal: deals, contact: contacts })
      .from(deals)
      .innerJoin(contacts, and(
        eq(deals.contactId, contacts.id),
        eq(deals.tenantId, contacts.tenantId),
      ))
      .where(and(
        eq(deals.tenantId, actor.tenantId),
        scopeCondition(actor, deals.ownerId),
        matchFilter(searchCondition(normalized, deals.title, contacts.name), ...docFilters),
      ))
      .orderBy(asc(deals.title))
      .limit(30)
      .all();
    for (const row of dealRows) {
      results.push({
        kind: 'DEAL',
        id: row.deal.id,
        title: row.deal.title,
        subtitle: `${row.contact.name} (${row.contact.type})`,
        route: '/funnel',
      });
    }

    const contactRows = this.db.select()
      .from(contacts)
      .where(and(
        eq(contacts.tenantId, actor.tenantId),
        scopeCondition(actor, contacts.ownerId),
        matchFilter(searchCondition(normalized, contacts.name, contacts.email), ...docFilters),
      ))
      .orderBy(asc(contacts.name))
      .limit(20)
      .all();
    for (const contact of contactRows) {
      results.push({
        kind: 'CONTACT',
        id: contact.id,
        title: contact.name,
        subtitle: `${contact.type} · ${contact.roleTitle}`,
        route: '/base',
      });
    }

    if (actor.role.permissions.includes('tarefas.self') || actor.role.permissions.includes('tarefas.manage')) {
      const taskRows = this.db.select()
        .from(tasks)
        .where(and(
          eq(tasks.tenantId, actor.tenantId),
          actor.role.permissions.includes('tarefas.manage')
            ? scopeCondition(actor, tasks.assigneeId)
            : eq(tasks.assigneeId, actor.id),
          eq(tasks.done, false),
          searchCondition(normalized, tasks.title, tasks.scheduledDate),
        ))
        .orderBy(asc(tasks.title))
        .limit(10)
        .all();
      for (const task of taskRows) {
        results.push({
          kind: 'TASK',
          id: task.id,
          title: task.title,
          subtitle: task.scheduledDate,
          route: '/tasks',
        });
      }
    }

    if (actor.role.permissions.includes('equipe.view') || actor.role.permissions.includes('tenant.roles')) {
      const memberRows = this.db.select()
        .from(users)
        .where(and(
          eq(users.tenantId, actor.tenantId),
          scopeCondition(actor, users.id),
          searchCondition(normalized, users.name, users.email),
        ))
        .orderBy(asc(users.name))
        .limit(10)
        .all();
      for (const member of memberRows) {
        results.push({
          kind: 'MEMBER',
          id: member.id,
          title: member.name,
          subtitle: member.email,
          route: '/team',
        });
      }
    }

    if (actor.role.permissions.includes('vendas.funnels')) {
      const funnelRows = this.db.select()
        .from(funnels)
        .where(and(
          eq(funnels.tenantId, actor.tenantId),
          searchCondition(normalized, funnels.name),
        ))
        .orderBy(asc(funnels.name))
        .limit(10)
        .all();
      for (const funnel of funnelRows) {
        results.push({
          kind: 'FUNNEL',
          id: funnel.id,
          title: funnel.name,
          subtitle: 'Funil comercial',
          route: '/funnel',
        });
      }
    }

    return results;
  }
}