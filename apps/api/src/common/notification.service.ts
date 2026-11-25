import { Inject, Injectable } from '@nestjs/common';
import type { NotificationDto } from '@avantcrm/contracts';
import { and, count, desc, eq, inArray, isNull, or } from 'drizzle-orm';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { notifications } from '../database/schema.js';
import { newId } from './ids.js';

export interface NotificationInput {
  tenantId: string;
  userId: string | null;
  type: string;
  title: string;
  body: string;
}

@Injectable()
export class NotificationService {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  notify(input: NotificationInput): void {
    this.db.insert(notifications).values({
      id: newId('ntf'),
      tenantId: input.tenantId,
      userId: input.userId,
      type: input.type,
      title: input.title,
      body: input.body,
      at: new Date().toISOString(),
      readAt: null,
    }).run();
  }

  list(tenantId: string, userId: string): NotificationDto[] {
    const rows = this.db.select()
      .from(notifications)
      .where(and(
        eq(notifications.tenantId, tenantId),
        or(eq(notifications.userId, userId), isNull(notifications.userId)),
      ))
      .orderBy(desc(notifications.at))
      .limit(50)
      .all();
    return rows.map((row) => ({
      id: row.id,
      type: row.type,
      title: row.title,
      body: row.body,
      at: row.at,
      readAt: row.readAt,
    }));
  }

  unreadCount(tenantId: string, userId: string): number {
    const row = this.db.select({ value: count() })
      .from(notifications)
      .where(and(
        eq(notifications.tenantId, tenantId),
        or(eq(notifications.userId, userId), isNull(notifications.userId)),
        isNull(notifications.readAt),
      ))
      .get();
    return row?.value ?? 0;
  }

  markRead(tenantId: string, userId: string, ids: string[]): void {
    if (!ids.length) return;
    this.db.update(notifications)
      .set({ readAt: new Date().toISOString() })
      .where(and(
        eq(notifications.tenantId, tenantId),
        or(eq(notifications.userId, userId), isNull(notifications.userId)),
        inArray(notifications.id, ids),
      ))
      .run();
  }
}
