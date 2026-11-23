import { Inject, Injectable } from '@nestjs/common';
import type { SearchResultDto, UserDto } from '@avantcrm/contracts';
import { and, asc, eq } from 'drizzle-orm';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { contacts, deals, funnels, stages, tasks, users } from '../database/schema.js';
import { scopeCondition } from '../crm/data-scope.js';

@Injectable()
export class SearchService {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  command(actor: UserDto, query = ''): SearchResultDto[] {
    const results: SearchResultDto[] = [];
    const normalized = query.trim().toLowerCase();

    const dealRows = this.db.select({ deal: deals, contact: contacts })
      .from(deals)
      .innerJoin(contacts, and(
        eq(deals.contactId, contacts.id),
        eq(deals.tenantId, contacts.tenantId),
      ))
      .where(and(eq(deals.tenantId, actor.tenantId), scopeCondition(actor, deals.ownerId)))
      .orderBy(asc(deals.title))
      .limit(30)
      .all();
    for (const row of dealRows) {
      if (normalized && !row.deal.title.toLowerCase().includes(normalized) && !row.contact.name.toLowerCase().includes(normalized)) continue;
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
      .where(and(eq(contacts.tenantId, actor.tenantId), scopeCondition(actor, contacts.ownerId)))
      .orderBy(asc(contacts.name))
      .limit(20)
      .all();
    for (const contact of contactRows) {
      if (normalized && !contact.name.toLowerCase().includes(normalized) && !contact.email.toLowerCase().includes(normalized)) continue;
      results.push({
        kind: 'CONTACT',
        id: contact.id,
        title: contact.name,
        subtitle: `${contact.type} · ${contact.roleTitle}`,
        route: '/base',
      });
    }

    if (actor.role.permissions.includes('tarefas.self')) {
      const taskRows = this.db.select()
        .from(tasks)
        .where(and(
          eq(tasks.tenantId, actor.tenantId),
          scopeCondition(actor, tasks.assigneeId),
          eq(tasks.done, false),
        ))
        .orderBy(asc(tasks.title))
        .limit(10)
        .all();
      for (const task of taskRows) {
        if (normalized && !task.title.toLowerCase().includes(normalized) && !task.scheduledDate.includes(normalized)) continue;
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
        .where(and(eq(users.tenantId, actor.tenantId), scopeCondition(actor, users.id)))
        .orderBy(asc(users.name))
        .limit(10)
        .all();
      for (const member of memberRows) {
        if (normalized && !member.name.toLowerCase().includes(normalized) && !member.email.toLowerCase().includes(normalized)) continue;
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
      const funnelRows = this.db.select({ funnel: funnels, stage: stages })
        .from(funnels)
        .innerJoin(stages, and(
          eq(funnels.id, stages.funnelId),
          eq(funnels.tenantId, stages.tenantId),
        ))
        .where(eq(funnels.tenantId, actor.tenantId))
        .orderBy(asc(funnels.name))
        .limit(10)
        .all();
      const seen = new Set<string>();
      for (const row of funnelRows) {
        if (seen.has(row.funnel.id) || (normalized && !row.funnel.name.toLowerCase().includes(normalized))) continue;
        seen.add(row.funnel.id);
        results.push({
          kind: 'FUNNEL',
          id: row.funnel.id,
          title: row.funnel.name,
          subtitle: 'Funil comercial',
          route: '/funnel',
        });
      }
    }

    return results;
  }
}