import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  type ChecklistItemDto,
  type CreateDealInput,
  type DealDto,
  type DealHistoryDto,
  type DealStatus,
  type MoveDealInput,
  type Permission,
  type UserDto,
} from '@avantcrm/contracts';
import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { QuotaService } from '../common/quota.service.js';
import { DATABASE, type AppDatabase } from '../database/database.js';
import {
  checklistCatalog,
  checklistItems,
  companies,
  contacts,
  deals,
  dealHistory,
  dealNotes,
  dealProducts,
  funnels,
  products,
  stageRequirements,
  stages,
  users,
} from '../database/schema.js';
import { toContactDto } from './contact.mapper.js';
import { scopeCondition } from './data-scope.js';

type QueryDatabase = Pick<AppDatabase, 'select' | 'insert' | 'update'>;
type DealRow = {
  deal: typeof deals.$inferSelect;
  contact: typeof contacts.$inferSelect;
  company: typeof companies.$inferSelect | null;
  ownerName: string;
};

type OutcomeInput = { status: Extract<DealStatus, 'WON' | 'LOST' | 'ARCHIVED'> };

@Injectable()
export class DealsService {
  constructor(
    @Inject(DATABASE) private readonly db: AppDatabase,
    private readonly quota: QuotaService,
  ) {}

  list(actor: UserDto): DealDto[] {
    const rows = this.dealSelection(this.db)
      .where(and(eq(deals.tenantId, actor.tenantId), scopeCondition(actor, deals.ownerId)))
      .orderBy(desc(deals.createdAt), desc(deals.id))
      .all();
    return this.hydrate(actor, rows);
  }

  listByContact(actor: UserDto, contactId: string): DealDto[] {
    const rows = this.dealSelection(this.db)
      .where(and(
        eq(deals.tenantId, actor.tenantId),
        eq(deals.contactId, contactId),
        scopeCondition(actor, deals.ownerId),
      ))
      .orderBy(desc(deals.createdAt), desc(deals.id))
      .all();
    return this.hydrate(actor, rows);
  }

  create(actor: UserDto, input: CreateDealInput): DealDto {
    this.requirePermission(actor, 'vendas.create');
    this.quota.assert('deals', actor.tenantId);
    const id = this.db.transaction((tx) => {
      const contact = tx.select().from(contacts)
        .where(and(
          eq(contacts.id, input.contactId),
          eq(contacts.tenantId, actor.tenantId),
          scopeCondition(actor, contacts.ownerId),
        ))
        .get();
      if (!contact) throw new BadRequestException({ statusCode: 400, message: 'Contato inválido' });

      const stageId: string | undefined = input.stageId;
      const initialStage = tx.select({ stage: stages }).from(stages)
        .innerJoin(funnels, and(eq(stages.funnelId, funnels.id), eq(stages.tenantId, funnels.tenantId)))
        .where(and(
          eq(stages.funnelId, input.funnelId),
          eq(stages.tenantId, actor.tenantId),
          ...(stageId ? [eq(stages.id, stageId)] : []),
        ))
        .orderBy(asc(stages.position))
        .limit(1)
        .get();
      if (!initialStage) {
        throw new BadRequestException({
          statusCode: 400,
          message: input.stageId ? 'Etapa inicial inválida para o funil informado' : 'Funil inválido',
        });
      }

      const dealId = `d-${randomUUID()}`;
      const at = new Date().toISOString();
      tx.insert(deals).values({
        id: dealId,
        tenantId: actor.tenantId,
        funnelId: input.funnelId,
        stageId: initialStage.stage.id,
        contactId: contact.id,
        ownerId: actor.id,
        title: input.title,
        valueCents: input.valueCents,
        stalledDays: 0,
        finStatus: 'NOVO',
        status: 'OPEN',
        channel: input.channel ?? 'Direto',
        createdAt: at,
        closedAt: null,
      }).run();

      const catalog = tx.select().from(checklistCatalog)
        .where(eq(checklistCatalog.tenantId, actor.tenantId))
        .orderBy(asc(checklistCatalog.position))
        .all();
      if (catalog.length) {
        tx.insert(checklistItems).values(catalog.map((item) => ({
          tenantId: actor.tenantId,
          dealId,
          key: item.key,
          label: item.label,
          done: false,
          position: item.position,
        }))).run();
      }
      this.recordHistory(tx, actor, dealId, at, 'CREATE', 'Criou o negócio (contrato)', `Etapa ${initialStage.stage.name}`);
      return dealId;
    });
    return this.get(actor, id);
  }

  move(actor: UserDto, id: string, input: MoveDealInput): DealDto {
    this.requirePermission(actor, 'vendas.create');
    const result = this.db.transaction((tx) => {
      const row = this.scopedDeal(tx, actor, id);
      if (!row) throw this.dealNotFound();
      this.requireOpen(row.deal.status);

      const target = tx.select().from(stages)
        .where(and(
          eq(stages.id, input.targetStageId),
          eq(stages.tenantId, actor.tenantId),
          eq(stages.funnelId, row.deal.funnelId),
        ))
        .get();
      if (!target) {
        throw new BadRequestException({
          statusCode: 400,
          message: 'A etapa alvo não pertence ao funil do negócio',
          code: 'INVALID_STAGE',
        });
      }
      if (target.id === row.deal.stageId) return { missing: [] as ChecklistItemDto[] };

      const requirements = tx.select().from(stageRequirements)
        .where(and(eq(stageRequirements.tenantId, actor.tenantId), eq(stageRequirements.stageId, target.id)))
        .orderBy(asc(stageRequirements.position))
        .all();
      const items = tx.select().from(checklistItems)
        .where(and(eq(checklistItems.tenantId, actor.tenantId), eq(checklistItems.dealId, id)))
        .all();
      const doneByKey = new Map(items.map((item) => [item.key, item.done]));
      const missing = requirements.filter((requirement) => doneByKey.get(requirement.key) !== true)
        .map((requirement) => ({ key: requirement.key, label: requirement.label, done: false }));
      const at = new Date().toISOString();

      if (missing.length) {
        this.recordHistory(
          tx,
          actor,
          id,
          at,
          'GUARD_BLOCK',
          `Movimentação bloqueada para "${target.name}"`,
          `Faltavam ${missing.length} requisito(s): ${missing.map((item) => item.label).join(', ')}`,
        );
        return { missing };
      }

      const previous = tx.select().from(stages)
        .where(and(eq(stages.id, row.deal.stageId), eq(stages.tenantId, actor.tenantId)))
        .get();
      tx.update(deals).set({ stageId: target.id, stalledDays: 0 })
        .where(and(eq(deals.id, id), eq(deals.tenantId, actor.tenantId)))
        .run();
      this.recordHistory(
        tx,
        actor,
        id,
        at,
        'STAGE',
        'Moveu etapa do funil',
        `${previous?.name ?? 'Etapa anterior'} → ${target.name}`,
      );
      return { missing };
    });

    if (result.missing.length) {
      throw new UnprocessableEntityException({
        statusCode: 422,
        message: 'Requisitos da etapa alvo não atendidos',
        code: 'STAGE_GUARD',
        missing: result.missing,
        targetStageId: input.targetStageId,
      });
    }
    return this.get(actor, id);
  }

  updateChecklist(actor: UserDto, id: string, key: string, done: boolean): DealDto {
    this.requirePermission(actor, 'vendas.create');
    this.db.transaction((tx) => {
      const row = this.scopedDeal(tx, actor, id);
      if (!row) throw this.dealNotFound();
      this.requireOpen(row.deal.status);
      const item = tx.select().from(checklistItems)
        .where(and(
          eq(checklistItems.tenantId, actor.tenantId),
          eq(checklistItems.dealId, id),
          eq(checklistItems.key, key),
        ))
        .get();
      if (!item) throw new NotFoundException({ statusCode: 404, message: 'Item de checklist não encontrado' });

      tx.update(checklistItems).set({ done })
        .where(and(
          eq(checklistItems.tenantId, actor.tenantId),
          eq(checklistItems.dealId, id),
          eq(checklistItems.key, key),
        ))
        .run();
      this.recordHistory(
        tx,
        actor,
        id,
        new Date().toISOString(),
        'CHECKLIST',
        done ? 'Concluiu item de checklist' : 'Reabriu item de checklist',
        `"${item.label}" marcado como ${done ? 'concluído' : 'pendente'}`,
      );
    });
    return this.get(actor, id);
  }

  addNote(actor: UserDto, id: string, text: string): DealDto {
    this.requirePermission(actor, 'vendas.create');
    this.db.transaction((tx) => {
      const row = this.scopedDeal(tx, actor, id);
      if (!row) throw this.dealNotFound();
      const at = new Date().toISOString();
      tx.insert(dealNotes).values({
        id: `n-${randomUUID()}`,
        tenantId: actor.tenantId,
        dealId: id,
        authorId: actor.id,
        author: actor.name,
        text,
        at,
      }).run();
      this.recordHistory(tx, actor, id, at, 'NOTE', 'Adicionou nota', text);
    });
    return this.get(actor, id);
  }

  addProduct(actor: UserDto, id: string, input: { productId: string; quantity: number; priceCents?: number | undefined }): DealDto {
    this.requirePermission(actor, 'vendas.create');
    this.db.transaction((tx) => {
      const row = this.scopedDeal(tx, actor, id);
      if (!row) throw this.dealNotFound();
      const product = tx.select().from(products)
        .where(and(eq(products.id, input.productId), eq(products.tenantId, actor.tenantId)))
        .get();
      if (!product) {
        throw new BadRequestException({ statusCode: 400, message: 'Produto inválido' });
      }
      const priceCents = input.priceCents ?? product.priceCents;
      const at = new Date().toISOString();
      tx.insert(dealProducts).values({
        id: `dp-${randomUUID()}`,
        tenantId: actor.tenantId,
        dealId: id,
        productId: product.id,
        name: product.name,
        priceCents,
        quantity: input.quantity,
      }).run();
      this.recordHistory(
        tx,
        actor,
        id,
        at,
        'PRODUCT',
        'Adicionou produto ao negócio',
        `${input.quantity}x ${product.name}`,
      );
    });
    return this.get(actor, id);
  }

  outcome(actor: UserDto, id: string, input: OutcomeInput): DealDto {
    this.requirePermission(actor, input.status === 'ARCHIVED' ? 'vendas.archive' : 'vendas.create');
    this.db.transaction((tx) => {
      const row = this.scopedDeal(tx, actor, id);
      if (!row) throw this.dealNotFound();
      this.requireOpen(row.deal.status);
      const at = new Date().toISOString();

      tx.update(deals).set({
        status: input.status,
        finStatus: input.status === 'WON' ? 'FATURADO' : row.deal.finStatus,
        closedAt: at,
      }).where(and(eq(deals.id, id), eq(deals.tenantId, actor.tenantId))).run();
      if (input.status === 'WON') {
        tx.update(contacts).set({ type: 'Cliente' })
          .where(and(eq(contacts.id, row.deal.contactId), eq(contacts.tenantId, actor.tenantId)))
          .run();
      }

      const summary = input.status === 'WON'
        ? 'Contrato Ganho'
        : input.status === 'LOST' ? 'Contrato Perdido' : 'Contrato Arquivado';
      const detail = input.status === 'WON'
        ? row.contact.type === 'Lead'
          ? `${row.contact.name} promovido(a) para Cliente`
          : `${row.contact.name} permanece como Cliente`
        : input.status === 'LOST' ? 'Negócio marcado como perdido' : 'Negócio arquivado';
      this.recordHistory(tx, actor, id, at, 'OUTCOME', summary, detail);
    });
    return this.get(actor, id);
  }

  private get(actor: UserDto, id: string): DealDto {
    const row = this.scopedDeal(this.db, actor, id);
    if (!row) throw this.dealNotFound();
    const deal = this.hydrate(actor, [row])[0];
    if (!deal) throw this.dealNotFound();
    return deal;
  }

  private dealSelection(db: QueryDatabase) {
    return db.select({ deal: deals, contact: contacts, company: companies, ownerName: users.name })
      .from(deals)
      .innerJoin(contacts, and(eq(deals.contactId, contacts.id), eq(deals.tenantId, contacts.tenantId)))
      .leftJoin(companies, and(
        eq(contacts.companyPjId, companies.id),
        eq(contacts.tenantId, companies.tenantId),
      ))
      .innerJoin(users, and(eq(deals.ownerId, users.id), eq(deals.tenantId, users.tenantId)));
  }

  private scopedDeal(db: QueryDatabase, actor: UserDto, id: string): DealRow | undefined {
    return this.dealSelection(db)
      .where(and(
        eq(deals.id, id),
        eq(deals.tenantId, actor.tenantId),
        scopeCondition(actor, deals.ownerId),
      ))
      .get();
  }

  private hydrate(actor: UserDto, rows: DealRow[]): DealDto[] {
    if (!rows.length) return [];
    const ids = rows.map((row) => row.deal.id);
    const checklistRows = this.db.select().from(checklistItems)
      .where(and(eq(checklistItems.tenantId, actor.tenantId), inArray(checklistItems.dealId, ids)))
      .orderBy(asc(checklistItems.position))
      .all();
    const historyRows = this.db.select().from(dealHistory)
      .where(and(eq(dealHistory.tenantId, actor.tenantId), inArray(dealHistory.dealId, ids)))
      .orderBy(desc(dealHistory.at), desc(dealHistory.id))
      .all();
    const noteRows = this.db.select().from(dealNotes)
      .where(and(eq(dealNotes.tenantId, actor.tenantId), inArray(dealNotes.dealId, ids)))
      .orderBy(asc(dealNotes.at), asc(dealNotes.id))
      .all();
    const productRows = this.db.select().from(dealProducts)
      .where(and(eq(dealProducts.tenantId, actor.tenantId), inArray(dealProducts.dealId, ids)))
      .orderBy(asc(dealProducts.id))
      .all();

    const checklistByDeal = new Map<string, ChecklistItemDto[]>();
    for (const item of checklistRows) {
      const list = checklistByDeal.get(item.dealId) ?? [];
      list.push({ key: item.key, label: item.label, done: item.done });
      checklistByDeal.set(item.dealId, list);
    }
    const historyByDeal = new Map<string, DealHistoryDto[]>();
    for (const event of historyRows) {
      const list = historyByDeal.get(event.dealId) ?? [];
      list.push({
        id: event.id,
        at: event.at,
        actor: event.actor,
        actorRole: event.actorRole,
        type: event.type,
        summary: event.summary,
        detail: event.detail,
      });
      historyByDeal.set(event.dealId, list);
    }

    const notesByDeal = new Map<string, DealDto['notes']>();
    for (const note of noteRows) {
      const list = notesByDeal.get(note.dealId) ?? [];
      list.push({ id: note.id, at: note.at, author: note.author, text: note.text });
      notesByDeal.set(note.dealId, list);
    }
    const productsByDeal = new Map<string, DealDto['products']>();
    for (const product of productRows) {
      const list = productsByDeal.get(product.dealId) ?? [];
      list.push({
        id: product.id,
        productId: product.productId,
        name: product.name,
        priceCents: product.priceCents,
        quantity: product.quantity,
      });
      productsByDeal.set(product.dealId, list);
    }

    const contactOwnerRows = this.db.select({ id: users.id, name: users.name })
      .from(users)
      .where(and(eq(users.tenantId, actor.tenantId), inArray(users.id, rows.map((row) => row.contact.ownerId))))
      .all();
    const contactOwnerNames = new Map(contactOwnerRows.map((row) => [row.id, row.name]));

    const stageRows = this.db.select({ id: stages.id, name: stages.name }).from(stages)
      .where(and(eq(stages.tenantId, actor.tenantId), inArray(stages.id, rows.map((row) => row.deal.stageId))))
      .all();
    const stageNames = new Map(stageRows.map((row) => [row.id, row.name]));

    const now = Date.now();
    return rows.map((row) => {
      const history = historyByDeal.get(row.deal.id) ?? [];
      const lastActivityAt = history[0]?.at ?? row.deal.createdAt;
      return {
        id: row.deal.id,
        funnelId: row.deal.funnelId,
        stageId: row.deal.stageId,
        stageName: stageNames.get(row.deal.stageId) ?? 'Sem etapa',
        title: row.deal.title,
        contactId: row.deal.contactId,
        contact: toContactDto(row.contact, row.company, contactOwnerNames.get(row.contact.ownerId) ?? null),
        valueCents: row.deal.valueCents,
        ownerId: row.deal.ownerId,
        ownerName: row.ownerName,
        stalledDays: Math.max(0, Math.floor((now - Date.parse(lastActivityAt)) / 86_400_000)),
        finStatus: row.deal.finStatus,
        status: row.deal.status,
        checklist: checklistByDeal.get(row.deal.id) ?? [],
        history,
        notes: notesByDeal.get(row.deal.id) ?? [],
        products: productsByDeal.get(row.deal.id) ?? [],
      };
    });
  }

  private recordHistory(
    db: Pick<QueryDatabase, 'insert'>,
    actor: UserDto,
    dealId: string,
    at: string,
    type: DealHistoryDto['type'],
    summary: string,
    detail: string,
  ): void {
    db.insert(dealHistory).values({
      id: `h-${randomUUID()}`,
      tenantId: actor.tenantId,
      dealId,
      at,
      actorId: actor.id,
      actor: actor.name,
      actorRole: actor.role.name,
      type,
      summary,
      detail,
    }).run();
  }

  private requirePermission(actor: UserDto, permission: Permission): void {
    if (!actor.role.permissions.includes(permission)) {
      throw new ForbiddenException({ statusCode: 403, message: 'Permissão insuficiente' });
    }
  }

  private requireOpen(status: DealStatus): void {
    if (status !== 'OPEN') {
      throw new BadRequestException({ statusCode: 400, message: 'O negócio já está encerrado' });
    }
  }

  private dealNotFound(): NotFoundException {
    return new NotFoundException({ statusCode: 404, message: 'Negócio não encontrado' });
  }
}
