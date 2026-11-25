import { Inject, Injectable } from '@nestjs/common';
import type { FinanceSummaryDto, UserDto } from '@avantcrm/contracts';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { requirePermission } from '../common/authorization.js';
import { scopeCondition } from '../crm/data-scope.js';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { checklistItems, dealHistory, deals, funnels, stages } from '../database/schema.js';

@Injectable()
export class FinanceService {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  summary(actor: UserDto): FinanceSummaryDto {
    requirePermission(actor, 'financeiro.view');

    const rows = this.db.select({ deal: deals, stage: stages, funnel: funnels })
      .from(deals)
      .innerJoin(stages, and(
        eq(stages.id, deals.stageId),
        eq(stages.tenantId, deals.tenantId),
      ))
      .innerJoin(funnels, and(
        eq(funnels.id, deals.funnelId),
        eq(funnels.tenantId, deals.tenantId),
      ))
      .where(and(
        eq(deals.tenantId, actor.tenantId),
        scopeCondition(actor, deals.ownerId),
      ))
      .orderBy(asc(funnels.name), asc(stages.position), asc(deals.id))
      .all();

    const open = rows.filter(({ deal }) => deal.status === 'OPEN');
    const won = rows.filter(({ deal }) => deal.status === 'WON');
    const lost = rows.filter(({ deal }) => deal.status === 'LOST');
    const openIds = open.map(({ deal }) => deal.id);
    const history = openIds.length
      ? this.db.select({ dealId: dealHistory.dealId, at: dealHistory.at })
        .from(dealHistory)
        .where(and(
          eq(dealHistory.tenantId, actor.tenantId),
          inArray(dealHistory.dealId, openIds),
        ))
        .orderBy(desc(dealHistory.at), desc(dealHistory.id))
        .all()
      : [];
    const latestActivityByDeal = new Map<string, string>();
    for (const event of history) {
      if (!latestActivityByDeal.has(event.dealId)) latestActivityByDeal.set(event.dealId, event.at);
    }
    const now = Date.now();

    const checklist = openIds.length
      ? this.db.select().from(checklistItems)
        .where(and(
          eq(checklistItems.tenantId, actor.tenantId),
          inArray(checklistItems.dealId, openIds),
        ))
        .all()
      : [];
    const checklistByDeal = new Map<string, { total: number; pending: number }>();
    for (const item of checklist) {
      const counts = checklistByDeal.get(item.dealId) ?? { total: 0, pending: 0 };
      counts.total += 1;
      if (!item.done) counts.pending += 1;
      checklistByDeal.set(item.dealId, counts);
    }

    const wonValue = sum(won.map(({ deal }) => deal.valueCents));
    const openValue = sum(open.map(({ deal }) => deal.valueCents));
    const avgTicketCents = open.length ? Math.round(openValue / open.length) : 0;
    const readyOpen = open.filter(({ deal }) => {
      const counts = checklistByDeal.get(deal.id);
      return counts !== undefined && counts.total > 0 && counts.pending === 0;
    }).length;

    const stageDistribution = new Map<string, { stageId: string; stageName: string; valueCents: number; count: number }>();
    for (const { deal, stage } of open) {
      const current = stageDistribution.get(stage.id) ?? {
        stageId: stage.id,
        stageName: stage.name,
        valueCents: 0,
        count: 0,
      };
      current.valueCents += deal.valueCents;
      current.count += 1;
      stageDistribution.set(stage.id, current);
    }

    return {
      pipelineCents: openValue,
      openDeals: open.length,
      billedCents: wonValue,
      wonDeals: won.length,
      avgTicketCents,
      aboveAvgPct: percentage(open.filter(({ deal }) => deal.valueCents >= avgTicketCents).length, open.length),
      conversionPct: percentage(won.length, won.length + lost.length + open.length),
      readinessPct: percentage(readyOpen, open.length),
      stalledOver3: open.filter(({ deal }) => {
        const lastActivity = latestActivityByDeal.get(deal.id) ?? deal.createdAt;
        const stalledDays = Math.floor((now - Date.parse(lastActivity)) / 86_400_000);
        return stalledDays >= 3;
      }).length,
      stageDistribution: [...stageDistribution.values()],
    };
  }
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function percentage(value: number, total: number): number {
  return total === 0 ? 0 : (value / total) * 100;
}
