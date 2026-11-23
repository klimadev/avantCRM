import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { QuotaDto } from '@avantcrm/contracts';
import { count, eq } from 'drizzle-orm';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { deals, funnels, tenants, tenantUsage, users } from '../database/schema.js';

export interface QuotaKind {
  resource: 'users' | 'deals' | 'funnels' | 'apiCalls';
  used: number;
  max: number;
}

@Injectable()
export class QuotaService {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  usage(tenantId: string): QuotaDto {
    const tenant = this.db.select().from(tenants).where(eq(tenants.id, tenantId)).get();
    if (!tenant) throw new HttpException({ statusCode: 409, message: 'Tenant inexistente', code: 'CONFLICT' }, HttpStatus.CONFLICT);
    const day = new Date().toISOString().slice(0, 10);
    const usageRow = this.db.select().from(tenantUsage).where(eq(tenantUsage.tenantId, tenantId)).all()
      .find((row) => row.day === day);
    return {
      users: { used: this.countRows(users, tenantId), max: tenant.maxUsers },
      deals: { used: this.countRows(deals, tenantId), max: tenant.maxDeals },
      funnels: { used: this.countRows(funnels, tenantId), max: tenant.maxFunnels },
      apiCalls: { used: usageRow?.apiCalls ?? 0, max: tenant.maxApiCalls },
    };
  }

  assert(resource: QuotaKind['resource'], tenantId: string): void {
    const quota = this.usage(tenantId);
    const current = quota[resource];
    if (current.used >= current.max) {
      throw new HttpException({
        statusCode: 402,
        message: `Cota de ${resource} atingida (${current.used}/${current.max})`,
        code: 'QUOTA_EXCEEDED',
      }, HttpStatus.PAYMENT_REQUIRED);
    }
  }

  registerApiCall(tenantId: string): void {
    const day = new Date().toISOString().slice(0, 10);
    const existing = this.db.select().from(tenantUsage).where(eq(tenantUsage.tenantId, tenantId)).all()
      .find((row) => row.day === day);
    if (existing) {
      this.db.update(tenantUsage).set({ apiCalls: existing.apiCalls + 1 }).where(eq(tenantUsage.tenantId, tenantId)).run();
      return;
    }
    this.db.insert(tenantUsage).values({ tenantId, day, apiCalls: 1 }).run();
  }

  private countRows(table: typeof users | typeof deals | typeof funnels, tenantId: string): number {
    const row = this.db.select({ value: count() }).from(table).where(eq(table.tenantId, tenantId)).get();
    return row?.value ?? 0;
  }
}
