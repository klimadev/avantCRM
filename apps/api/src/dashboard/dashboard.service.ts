import { Inject, Injectable } from '@nestjs/common';
import type { DashboardDto, UserDto } from '@avantcrm/contracts';
import { and, eq } from 'drizzle-orm';
import { scopeCondition } from '../crm/data-scope.js';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { deals } from '../database/schema.js';

@Injectable()
export class DashboardService {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  getDashboard(actor: UserDto): DashboardDto {
    const visibleDeals = this.db.select({
      status: deals.status,
      valueCents: deals.valueCents,
      channel: deals.channel,
      createdAt: deals.createdAt,
      closedAt: deals.closedAt,
    }).from(deals).where(and(
      eq(deals.tenantId, actor.tenantId),
      scopeCondition(actor, deals.ownerId),
    )).all();

    const open = visibleDeals.filter((deal) => deal.status === 'OPEN');
    const won = visibleDeals.filter((deal) => deal.status === 'WON');
    const lost = visibleDeals.filter((deal) => deal.status === 'LOST');
    const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
    const conversionRate = percentage(won.length, won.length + lost.length);

    const months = Array.from({ length: 12 }, (_, index) => {
      const date = new Date();
      return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - 11 + index, 1))
        .toISOString().slice(0, 7);
    });
    const monthly = months.map((month) => {
      const monthlyDeals = visibleDeals.filter((deal) =>
        (deal.closedAt ?? deal.createdAt).slice(0, 7) === month);
      const monthlyWon = monthlyDeals.filter((deal) => deal.status === 'WON');
      const monthlyLost = monthlyDeals.filter((deal) => deal.status === 'LOST').length;
      return {
        month,
        revenueCents: sum(monthlyWon.map((deal) => deal.valueCents)),
        conversionRate: percentage(monthlyWon.length, monthlyWon.length + monthlyLost),
      };
    });

    const channelCounts = new Map<string, number>();
    for (const deal of visibleDeals) {
      channelCounts.set(deal.channel, (channelCounts.get(deal.channel) ?? 0) + 1);
    }
    const channels = [...channelCounts].map(([name, value]) => ({
      name,
      value,
      percentage: percentage(value, visibleDeals.length),
    })).sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));

    return {
      metrics: {
        activeSalesCents: sum(open.map((deal) => deal.valueCents)),
        revenueCents: sum(won.map((deal) => deal.valueCents)),
        productsSold: won.length,
        conversionRate,
      },
      monthly,
      score: Math.round(conversionRate),
      maxScore: 100,
      totalVisits: visibleDeals.length,
      channels,
    };
  }
}

function percentage(value: number, total: number): number {
  return total === 0 ? 0 : (value / total) * 100;
}
