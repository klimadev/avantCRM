import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  ChecklistCatalogDto,
  CreateFunnelInput,
  CreateStageInput,
  FunnelConfigDto,
  FunnelDto,
  StageDto,
  UpdateStageInput,
  UserDto,
} from '@avantcrm/contracts';
import { and, asc, count, eq, inArray } from 'drizzle-orm';
import { requirePermission } from '../common/authorization.js';
import { newId } from '../common/ids.js';
import { QuotaService } from '../common/quota.service.js';
import { DATABASE, type AppDatabase } from '../database/database.js';
import {
  checklistCatalog,
  checklistItems,
  deals,
  funnels,
  stageRequirements,
  stages,
} from '../database/schema.js';
import { scopeCondition } from './data-scope.js';

type FunnelUpdate = { name?: string | undefined; dot?: string | undefined };

@Injectable()
export class FunnelsService {
  constructor(
    @Inject(DATABASE) private readonly db: AppDatabase,
    private readonly quota: QuotaService,
  ) {}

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
    const openRows = this.db.select({ funnelId: deals.funnelId, value: count() })
      .from(deals)
      .where(and(
        eq(deals.tenantId, actor.tenantId),
        eq(deals.status, 'OPEN'),
        scopeCondition(actor, deals.ownerId),
      ))
      .groupBy(deals.funnelId)
      .all();
    const openByFunnel = new Map(openRows.map((row) => [row.funnelId, row.value]));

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
      openDeals: openByFunnel.get(funnel.id) ?? 0,
    }));
  }

  config(actor: UserDto): FunnelConfigDto[] {
    requirePermission(actor, 'vendas.funnels');
    const funnelRows = this.db.select().from(funnels)
      .where(eq(funnels.tenantId, actor.tenantId))
      .orderBy(asc(funnels.name))
      .all();
    if (!funnelRows.length) return [];

    const funnelIds = funnelRows.map((funnel) => funnel.id);
    const stageRows = this.db.select().from(stages)
      .where(and(eq(stages.tenantId, actor.tenantId), inArray(stages.funnelId, funnelIds)))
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
    const openRows = this.db.select({ funnelId: deals.funnelId, value: count() })
      .from(deals)
      .where(and(
        eq(deals.tenantId, actor.tenantId),
        eq(deals.status, 'OPEN'),
        scopeCondition(actor, deals.ownerId),
      ))
      .groupBy(deals.funnelId)
      .all();
    const openByFunnel = new Map(openRows.map((row) => [row.funnelId, row.value]));

    return funnelRows.map((funnel) => ({
      id: funnel.id,
      name: funnel.name,
      dot: funnel.dot,
      stages: stageRows.filter((stage) => stage.funnelId === funnel.id).map((stage) => ({
        id: stage.id,
        name: stage.name,
        position: stage.position,
        reqs: requirementRows.filter((requirement) => requirement.stageId === stage.id)
          .map((requirement) => ({ key: requirement.key, label: requirement.label })),
      })),
      openDeals: openByFunnel.get(funnel.id) ?? 0,
    }));
  }

  create(actor: UserDto, input: CreateFunnelInput): FunnelDto {
    requirePermission(actor, 'vendas.funnels');
    this.quota.assert('funnels', actor.tenantId);
    const id = newId('fun');
    this.db.insert(funnels).values({
      id,
      tenantId: actor.tenantId,
      name: input.name,
      dot: input.dot,
    }).run();
    return { id, name: input.name, dot: input.dot, stages: [], openDeals: 0 };
  }

  update(actor: UserDto, id: string, input: FunnelUpdate): FunnelDto {
    requirePermission(actor, 'vendas.funnels');
    const funnel = this.db.select().from(funnels)
      .where(and(eq(funnels.id, id), eq(funnels.tenantId, actor.tenantId)))
      .get();
    if (!funnel) throw new NotFoundException({ statusCode: 404, message: 'Funil não encontrado' });

    const name = input.name ?? funnel.name;
    const dot = input.dot ?? funnel.dot;
    this.db.update(funnels).set({ name, dot })
      .where(and(eq(funnels.id, id), eq(funnels.tenantId, actor.tenantId)))
      .run();
    const listed = this.list(actor).find((item) => item.id === id);
    return {
      id,
      name,
      dot,
      stages: listed?.stages ?? [],
      openDeals: listed?.openDeals ?? 0,
    };
  }

  createStage(actor: UserDto, funnelId: string, input: CreateStageInput): StageDto {
    requirePermission(actor, 'vendas.funnels');
    const stageId = this.db.transaction((tx) => {
      const funnel = tx.select().from(funnels)
        .where(and(eq(funnels.id, funnelId), eq(funnels.tenantId, actor.tenantId)))
        .get();
      if (!funnel) throw new NotFoundException({ statusCode: 404, message: 'Funil não encontrado' });

      const requirements = this.requireCatalogKeys(tx, actor, input.reqs);
      const current = tx.select().from(stages)
        .where(and(eq(stages.tenantId, actor.tenantId), eq(stages.funnelId, funnelId)))
        .orderBy(asc(stages.position))
        .all();
      const position = Math.min(input.position ?? current.length, current.length);
      current.filter((stage) => stage.position >= position).forEach((stage) => {
        tx.update(stages).set({ position: stage.position + 1 })
          .where(and(eq(stages.id, stage.id), eq(stages.tenantId, actor.tenantId)))
          .run();
      });

      const id = newId('stg');
      tx.insert(stages).values({ id, tenantId: actor.tenantId, funnelId, name: input.name, position }).run();
      requirements.forEach((requirement, requirementPosition) => {
        tx.insert(stageRequirements).values({
          tenantId: actor.tenantId,
          stageId: id,
          key: requirement.key,
          label: requirement.label,
          position: requirementPosition,
        }).run();
      });
      this.addMissingChecklistItems(tx, actor, funnelId, requirements.map((item) => item.key));
      return id;
    });
    return this.stage(actor, stageId);
  }

  updateStage(actor: UserDto, stageId: string, input: UpdateStageInput): StageDto {
    requirePermission(actor, 'vendas.funnels');
    this.db.transaction((tx) => {
      const stage = tx.select().from(stages)
        .where(and(eq(stages.id, stageId), eq(stages.tenantId, actor.tenantId)))
        .get();
      if (!stage) throw new NotFoundException({ statusCode: 404, message: 'Etapa não encontrada' });

      if (input.name !== undefined) {
        tx.update(stages).set({ name: input.name })
          .where(and(eq(stages.id, stageId), eq(stages.tenantId, actor.tenantId)))
          .run();
      }
      if (input.position !== undefined) {
        const current = tx.select().from(stages)
          .where(and(eq(stages.tenantId, actor.tenantId), eq(stages.funnelId, stage.funnelId)))
          .orderBy(asc(stages.position))
          .all()
          .filter((item) => item.id !== stageId);
        const position = Math.min(input.position, current.length);
        current.splice(position, 0, stage);
        current.forEach((item, index) => {
          tx.update(stages).set({ position: index })
            .where(and(eq(stages.id, item.id), eq(stages.tenantId, actor.tenantId)))
            .run();
        });
      }

      if (input.reqs !== undefined) {
        const requirements = this.requireCatalogKeys(tx, actor, input.reqs);
        const keys = requirements.map((item) => item.key);
        const existing = tx.select().from(stageRequirements)
          .where(and(eq(stageRequirements.tenantId, actor.tenantId), eq(stageRequirements.stageId, stageId)))
          .all();
        const removed = existing.filter((item) => !keys.includes(item.key)).map((item) => item.key);
        if (removed.length) {
          tx.delete(stageRequirements).where(and(
            eq(stageRequirements.tenantId, actor.tenantId),
            eq(stageRequirements.stageId, stageId),
            inArray(stageRequirements.key, removed),
          )).run();
        }
        requirements.forEach((requirement, position) => {
          tx.insert(stageRequirements).values({
            tenantId: actor.tenantId,
            stageId,
            key: requirement.key,
            label: requirement.label,
            position,
          }).onConflictDoUpdate({
            target: [stageRequirements.stageId, stageRequirements.key],
            set: { label: requirement.label, position },
          }).run();
        });
        this.addMissingChecklistItems(tx, actor, stage.funnelId, keys);
      }
    });
    return this.stage(actor, stageId);
  }

  listCatalog(actor: UserDto): ChecklistCatalogDto[] {
    requirePermission(actor, 'vendas.funnels');
    return this.db.select().from(checklistCatalog)
      .where(eq(checklistCatalog.tenantId, actor.tenantId))
      .orderBy(asc(checklistCatalog.position), asc(checklistCatalog.key))
      .all()
      .map((item) => ({ key: item.key, label: item.label, position: item.position }));
  }

  createCatalogKey(actor: UserDto, input: { key: string; label: string }): ChecklistCatalogDto {
    requirePermission(actor, 'vendas.funnels');
    return this.db.transaction((tx) => {
      const existing = tx.select().from(checklistCatalog)
        .where(and(eq(checklistCatalog.tenantId, actor.tenantId), eq(checklistCatalog.key, input.key)))
        .get();
      if (existing) {
        throw new ConflictException({
          statusCode: 409,
          message: 'Já existe um item de checklist com esta chave',
          code: 'CONFLICT',
        });
      }
      const last = tx.select().from(checklistCatalog)
        .where(eq(checklistCatalog.tenantId, actor.tenantId))
        .orderBy(asc(checklistCatalog.position))
        .all()
        .at(-1);
      const position = (last?.position ?? -1) + 1;
      tx.insert(checklistCatalog).values({
        tenantId: actor.tenantId,
        key: input.key,
        label: input.label,
        position,
      }).run();
      this.addMissingChecklistItems(tx, actor, null, [input.key], input.label, position);
      return { key: input.key, label: input.label, position };
    });
  }

  private stage(actor: UserDto, stageId: string): StageDto {
    const stage = this.db.select().from(stages)
      .where(and(eq(stages.id, stageId), eq(stages.tenantId, actor.tenantId)))
      .get();
    if (!stage) throw new NotFoundException({ statusCode: 404, message: 'Etapa não encontrada' });
    const requirements = this.db.select().from(stageRequirements)
      .where(and(
        eq(stageRequirements.tenantId, actor.tenantId),
        eq(stageRequirements.stageId, stageId),
      ))
      .orderBy(asc(stageRequirements.position))
      .all();
    return {
      id: stage.id,
      name: stage.name,
      position: stage.position,
      reqs: requirements.map((requirement) => requirement.key),
    };
  }

  private requireCatalogKeys(
    db: Pick<AppDatabase, 'select'>,
    actor: UserDto,
    keys: string[],
  ): Array<{ key: string; label: string }> {
    const unique = [...new Set(keys)];
    const catalog = db.select().from(checklistCatalog)
      .where(eq(checklistCatalog.tenantId, actor.tenantId))
      .all();
    const byKey = new Map(catalog.map((item) => [item.key, item.label]));
    const missing = unique.filter((key) => !byKey.has(key));
    if (missing.length) {
      throw new BadRequestException({
        statusCode: 400,
        message: `Chave(s) de checklist inválida(s): ${missing.join(', ')}`,
        code: 'INVALID_STAGE',
      });
    }
    return unique.map((key) => ({ key, label: byKey.get(key) as string }));
  }

  private addMissingChecklistItems(
    db: Pick<AppDatabase, 'select' | 'insert'>,
    actor: UserDto,
    funnelId: string | null,
    keys: string[],
    fallbackLabel?: string,
    fallbackPosition?: number,
  ): void {
    const unique = [...new Set(keys)];
    if (!unique.length) return;
    const dealRows = db.select({ deal: deals })
      .from(deals)
      .where(and(
        eq(deals.tenantId, actor.tenantId),
        eq(deals.status, 'OPEN'),
        ...(funnelId ? [eq(deals.funnelId, funnelId)] : []),
      ))
      .all();
    if (!dealRows.length) return;

    const catalog = db.select().from(checklistCatalog)
      .where(and(eq(checklistCatalog.tenantId, actor.tenantId), inArray(checklistCatalog.key, unique)))
      .all();
    const labels = new Map(catalog.map((item) => [item.key, item.label]));
    const positions = new Map(catalog.map((item) => [item.key, item.position]));
    for (const dealRow of dealRows) {
      const existing = db.select({ key: checklistItems.key }).from(checklistItems)
        .where(and(
          eq(checklistItems.tenantId, actor.tenantId),
          eq(checklistItems.dealId, dealRow.deal.id),
        ))
        .all();
      const existingKeys = new Set(existing.map((item) => item.key));
      const values = unique.filter((key) => !existingKeys.has(key)).map((key) => ({
        tenantId: actor.tenantId,
        dealId: dealRow.deal.id,
        key,
        label: labels.get(key) ?? fallbackLabel ?? key,
        done: false,
        position: positions.get(key) ?? fallbackPosition ?? 0,
      }));
      if (values.length) db.insert(checklistItems).values(values).run();
    }
  }
}
