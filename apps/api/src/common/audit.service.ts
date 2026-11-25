import { Inject, Injectable } from '@nestjs/common';
import type { AuditLogDto, PlatformAuditPageDto } from '@avantcrm/contracts';
import { count, desc, eq, inArray } from 'drizzle-orm';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { auditLogs, tenants } from '../database/schema.js';
import { newId } from './ids.js';

export interface AuditEntry {
  tenantId: string | null;
  actorId: string | null;
  actorName: string;
  action: string;
  detail: string;
}

@Injectable()
export class AuditService {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  record(entry: AuditEntry): void {
    this.db.insert(auditLogs).values({
      id: newId('aud'),
      tenantId: entry.tenantId,
      actorId: entry.actorId,
      actorName: entry.actorName,
      action: entry.action,
      detail: entry.detail,
      at: new Date().toISOString(),
    }).run();
  }

  list(limit = 100): AuditLogDto[] {
    return this.listRows(limit);
  }

  listPage(page = 1, pageSize = 25): PlatformAuditPageDto {
    return {
      items: this.listRows(pageSize, (page - 1) * pageSize),
      total: this.db.select({ value: count() }).from(auditLogs).get()?.value ?? 0,
      page,
      pageSize,
    };
  }

  listForTenant(tenantId: string, limit = 100): AuditLogDto[] {
    return this.list(500).filter((log) => log.tenantId === tenantId).slice(0, limit);
  }

  idsIn(ids: string[]): string[] {
    if (!ids.length) return [];
    return this.db.select({ id: auditLogs.id }).from(auditLogs).where(inArray(auditLogs.id, ids)).all().map((row) => row.id);
  }

  private listRows(limit: number, offset = 0): AuditLogDto[] {
    const rows = this.db.select({ log: auditLogs, tenant: tenants })
      .from(auditLogs)
      .leftJoin(tenants, eq(auditLogs.tenantId, tenants.id))
      .orderBy(desc(auditLogs.at))
      .limit(limit)
      .offset(offset)
      .all();
    return rows.map(({ log, tenant }) => ({
      id: log.id,
      at: log.at,
      actorName: log.actorName,
      action: log.action,
      detail: log.detail,
      tenantId: log.tenantId,
      tenantName: tenant?.name ?? null,
    }));
  }
}
