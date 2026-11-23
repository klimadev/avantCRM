import { Inject, Injectable } from '@nestjs/common';
import type { FunnelDto, UserDto } from '@avantcrm/contracts';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { funnels, stageRequirements, stages } from '../database/schema.js';

@Injectable()
export class FunnelsService {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  list(actor: UserDto): FunnelDto[] {
    const funnelRows = this.db.select().from(funnels)
      .where(eq(funnels.tenantId, actor.tenantId))
      .orderBy(asc(funnels.name))
      .all();
    if (!funnelRows.length) return [];

    const stageRows = this.db.select().from(stages)
      .where(and(
        eq(stages.tenantId, actor.tenantId),
        inArray(stages.funnelId, funnelRows.map((funnel) => funnel.id)),
      ))
      .orderBy(asc(stages.position))
      .all();
    const stageIds = stageRows.map((stage) => stage.id);
    const requirementRows = stageIds.length
      ? this.db.select().from(stageRequirements)
        .where(and(
          eq(stageRequirements.tenantId, actor.tenantId),
          inArray(stageRequirements.stageId, stageIds),
        ))
        .orderBy(asc(stageRequirements.position))
        .all()
      : [];

    return funnelRows.map((funnel) => ({
      id: funnel.id,
      name: funnel.name,
      dot: funnel.dot,
      stages: stageRows.filter((stage) => stage.funnelId === funnel.id).map((stage) => ({
        id: stage.id,
        name: stage.name,
        position: stage.position,
        reqs: requirementRows.filter((requirement) => requirement.stageId === stage.id)
          .map((requirement) => requirement.key),
      })),
    }));
  }
}
