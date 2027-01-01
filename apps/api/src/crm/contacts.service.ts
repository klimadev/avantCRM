import { BadRequestException, HttpStatus, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { ContactDto, ContactProfileDto, ContactWorkspaceDto, ContactSignalDto, ContactEnrichmentDto, ContactCampaignRecipientDto, ContactCampaignEventDto, CreateContactInput, UpdateContactInput, UserDto } from '@avantcrm/contracts';
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import { requirePermission } from '../common/authorization.js';
import { newId } from '../common/ids.js';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { campaignRecipients, campaigns, campaignEvents, companies, contactTouches, contacts, deals, tasks, users } from '../database/schema.js';
import { toContactDto, type ContactFollowUpInfo, type ContactTouchInfo } from './contact.mapper.js';
import { scopeCondition } from './data-scope.js';
import { DealsService } from './deals.service.js';
import { assertUniqueContactDocument, assertUniqueDocument, normalizeDocument } from '../common/document.utils.js';
@Injectable()
export class ContactsService {
  constructor(
    @Inject(DATABASE) private readonly db: AppDatabase,
    private readonly deals: DealsService,
  ) {}

  async list(actor: UserDto): Promise<ContactDto[]> {
    const rows = this.db.select({ contact: contacts, company: companies })
      .from(contacts)
      .leftJoin(companies, and(
        eq(contacts.companyPjId, companies.id),
        eq(contacts.tenantId, companies.tenantId),
      ))
      .where(and(eq(contacts.tenantId, actor.tenantId), scopeCondition(actor, contacts.ownerId)))
      .orderBy(asc(contacts.name))
      .all();

    const ids = rows.map((row) => row.contact.id);
    const touches = this.latestTouches(actor, ids);
    const followUps = this.nextFollowUps(actor, ids);
    return rows.map((row) => toContactDto(
      row.contact,
      row.company ?? null,
      this.ownerName(actor, row.contact.ownerId),
      touches.get(row.contact.id) ?? null,
      followUps.get(row.contact.id) ?? null,
    ));
  }

  /** Último toque por contato (tabela append-only `contact_touches`). */
  private latestTouches(actor: UserDto, contactIds: string[]): Map<string, ContactTouchInfo> {
    const map = new Map<string, ContactTouchInfo>();
    if (!contactIds.length) return map;
    const rows = this.db.select().from(contactTouches)
      .where(and(eq(contactTouches.tenantId, actor.tenantId), inArray(contactTouches.contactId, contactIds)))
      .orderBy(desc(contactTouches.at), desc(contactTouches.id))
      .all();
    for (const row of rows) {
      if (!map.has(row.contactId)) {
        map.set(row.contactId, { at: row.at, channel: row.channel, summary: row.summary });
      }
    }
    return map;
  }

  /** Próximo follow-up aberto por contato: tarefa pendente mais antiga dos
   *  negócios do contato (scheduledDate asc). Sem tarefa → ausente no mapa. */
  private nextFollowUps(actor: UserDto, contactIds: string[]): Map<string, ContactFollowUpInfo> {
    const map = new Map<string, ContactFollowUpInfo>();
    if (!contactIds.length) return map;
    const rows = this.db.select({ date: tasks.scheduledDate, title: tasks.title, contactId: deals.contactId })
      .from(tasks)
      .innerJoin(deals, and(eq(tasks.dealId, deals.id), eq(tasks.tenantId, deals.tenantId)))
      .where(and(
        eq(tasks.tenantId, actor.tenantId),
        eq(tasks.done, false),
        isNull(tasks.runningSince),
        inArray(deals.contactId, contactIds),
      ))
      .orderBy(asc(tasks.scheduledDate), asc(tasks.createdAt), asc(tasks.id))
      .all();
    for (const row of rows) {
      if (!map.has(row.contactId)) map.set(row.contactId, { date: row.date, title: row.title });
    }
    return map;
  }

  /** Registra um toque real (WhatsApp/ligação/e-mail/nota/tarefa). Chamado
   *  pelas ações do detalhe; mantém ÚLTIMO e a view "Sem retorno" honestos. */
  recordTouch(actor: UserDto, contactId: string, channel: string, summary = ''): ContactTouchInfo {
    const contact = this.getContactRow(actor, contactId);
    const touch: ContactTouchInfo = {
      at: new Date().toISOString(),
      channel,
      summary: summary.slice(0, 160),
    };
    this.db.insert(contactTouches).values({
      id: newId('touch'),
      tenantId: actor.tenantId,
      contactId: contact.id,
      channel: touch.channel,
      summary: touch.summary,
      at: touch.at,
      actorId: actor.id,
    }).run();
    return touch;
  }

  async create(actor: UserDto, input: CreateContactInput): Promise<ContactDto> {
    requirePermission(actor, 'vendas.create');

    let company: typeof companies.$inferSelect | undefined;
    let documentType: 'CNPJ' | 'CPF' | null = null;
    let cnpj: string | null = null;
    let cpf: string | null = null;
    if (input.companyPjId) {
      company = this.db.select().from(companies)
        .where(and(eq(companies.id, input.companyPjId), eq(companies.tenantId, actor.tenantId)))
        .get();
      if (!company) throw new BadRequestException({ statusCode: 400, message: 'Empresa inválida' });
    }

    if (input.document !== undefined) {
      const normalized = normalizeDocument(input.document.value);
      documentType = normalized.type;
      if (normalized.type === 'CNPJ') {
        cnpj = normalized.digits;
        if (!input.companyPjId) {
          throw new BadRequestException({ statusCode: 400, message: 'companyPjId é obrigatório para contato com CNPJ' });
        }
      } else {
        cpf = normalized.digits;
      }
      // (1) mesmo documento já usado por outro contato deste tenant
      assertUniqueContactDocument(this.db, actor.tenantId, normalized.type, normalized.digits);
      // (2) mesmo documento já cadastrado como empresa deste tenant,
      //     exceto a empresa à qual o contato está sendo vinculado
      assertUniqueDocument(this.db, actor.tenantId, normalized.type, normalized.digits, input.companyPjId ?? undefined);
    }
    const contact = {
      id: newId('contact'),
      tenantId: actor.tenantId,
      companyPjId: company?.id ?? null,
      ownerId: actor.id,
      name: input.name,
      roleTitle: input.roleTitle,
      email: input.email,
      phone: input.phone,
      type: input.type,
      origin: input.origin ?? 'Direto',
      documentType,
      cnpj,
      cpf,
    };
    this.db.insert(contacts).values(contact).run();

    return toContactDto(contact, company ?? null, this.ownerName(actor, contact.ownerId));
  }

  async update(actor: UserDto, id: string, input: UpdateContactInput): Promise<ContactDto> {
    requirePermission(actor, 'vendas.create');
    const existing = this.getContactRow(actor, id);

    let company: typeof companies.$inferSelect | null | undefined;
    if (input.companyPjId !== undefined) {
      if (input.companyPjId === null) {
        // Desvincular só faz sentido sem documento CNPJ (regra do create).
        const effectiveDocType = input.document?.type ?? existing.documentType;
        if (effectiveDocType === 'CNPJ') {
          throw new BadRequestException({ statusCode: 400, message: 'Contato com CNPJ exige empresa vinculada' });
        }
        company = null;
      } else {
        company = this.db.select().from(companies)
          .where(and(eq(companies.id, input.companyPjId), eq(companies.tenantId, actor.tenantId)))
          .get() ?? null;
        if (!company) throw new BadRequestException({ statusCode: 400, message: 'Empresa inválida' });
      }
    }

    let documentType = existing.documentType;
    let cnpj = existing.cnpj;
    let cpf = existing.cpf;
    if (input.document !== undefined) {
      const normalized = normalizeDocument(input.document.value);
      // O tipo declarado precisa bater com a quantidade de dígitos.
      if (normalized.type !== input.document.type) {
        throw new BadRequestException({ statusCode: 400, message: `Documento ${input.document.type} inválido` });
      }
      documentType = normalized.type;
      cnpj = normalized.type === 'CNPJ' ? normalized.digits : null;
      cpf = normalized.type === 'CPF' ? normalized.digits : null;
      assertUniqueContactDocument(this.db, actor.tenantId, normalized.type, normalized.digits, id);
      assertUniqueDocument(this.db, actor.tenantId, normalized.type, normalized.digits, input.companyPjId ?? existing.companyPjId ?? undefined);
    }

    const resolvedCompanyPjId = input.companyPjId === undefined ? existing.companyPjId : input.companyPjId;
    if (documentType === 'CNPJ' && !resolvedCompanyPjId) {
      throw new BadRequestException({ statusCode: 400, message: 'companyPjId é obrigatório para contato com CNPJ' });
    }

    let ownerId = existing.ownerId;
    if (input.ownerId !== undefined) {
      const owner = this.db.select({ id: users.id })
        .from(users)
        .where(and(eq(users.id, input.ownerId), eq(users.tenantId, actor.tenantId)))
        .get();
      if (!owner) throw new BadRequestException({ statusCode: 400, message: 'Responsável inválido' });
      ownerId = input.ownerId;
    }

    const patch = {
      name: input.name ?? existing.name,
      roleTitle: input.roleTitle ?? existing.roleTitle,
      email: input.email ?? existing.email,
      phone: input.phone ?? existing.phone,
      type: input.type ?? existing.type,
      origin: input.origin ?? existing.origin,
      companyPjId: resolvedCompanyPjId,
      ownerId,
      documentType,
      cnpj,
      cpf,
    };
    this.db.update(contacts).set(patch).where(and(eq(contacts.id, id), eq(contacts.tenantId, actor.tenantId))).run();

    const resolvedCompany = company !== undefined
      ? company
      : resolvedCompanyPjId
        ? this.db.select().from(companies).where(and(eq(companies.id, resolvedCompanyPjId), eq(companies.tenantId, actor.tenantId))).get() ?? null
        : null;
    return toContactDto({ ...existing, ...patch }, resolvedCompany, this.ownerName(actor, ownerId));
  }

  async remove(actor: UserDto, id: string): Promise<void> {
    requirePermission(actor, 'vendas.archive');
    this.getContactRow(actor, id);

    const linkedDeals = this.db.select({ id: deals.id }).from(deals)
      .where(and(eq(deals.contactId, id), eq(deals.tenantId, actor.tenantId)))
      .all();
    if (linkedDeals.length > 0) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Contato possui negócios vinculados e não pode ser excluído. Os negócios permanecem no cadastro.',
      });
    }
    const linkedRecipients = this.db.select({ id: campaignRecipients.contactId }).from(campaignRecipients)
      .where(eq(campaignRecipients.contactId, id))
      .all();
    if (linkedRecipients.length > 0) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Contato possui destinatários de campanha vinculados e não pode ser excluído.',
      });
    }

    this.db.delete(contacts).where(and(eq(contacts.id, id), eq(contacts.tenantId, actor.tenantId))).run();
  }

  private getContactRow(actor: UserDto, id: string) {
    const row = this.db.select().from(contacts)
      .where(and(
        eq(contacts.id, id),
        eq(contacts.tenantId, actor.tenantId),
        scopeCondition(actor, contacts.ownerId),
      ))
      .get();
    if (!row) throw new NotFoundException({ statusCode: 404, message: 'Contato não encontrado' });
    return row;
  }

  async profile(actor: UserDto, id: string): Promise<ContactProfileDto> {
    const row = this.db.select({ contact: contacts, company: companies })
      .from(contacts)
      .leftJoin(companies, and(
        eq(contacts.companyPjId, companies.id),
        eq(contacts.tenantId, companies.tenantId),
      ))
      .where(and(
        eq(contacts.id, id),
        eq(contacts.tenantId, actor.tenantId),
        scopeCondition(actor, contacts.ownerId),
      ))
      .get();
    if (!row) throw new NotFoundException({ statusCode: 404, message: 'Contato não encontrado' });
    const deals = this.deals.listByContact(actor, id);
    const touches = this.latestTouches(actor, [id]);
    const followUps = this.nextFollowUps(actor, [id]);
    return {
      contact: toContactDto(
        row.contact,
        row.company ?? null,
        this.ownerName(actor, row.contact.ownerId),
        touches.get(id) ?? null,
        followUps.get(id) ?? null,
      ),
      deals,
      totalCents: deals.reduce((total, deal) => total + deal.valueCents, 0),
    };
  }

  private ownerName(actor: UserDto, ownerId: string): string | null {
    const owner = this.db.select({ name: users.name })
      .from(users)
      .where(and(eq(users.id, ownerId), eq(users.tenantId, actor.tenantId)))
      .get();
    return owner?.name?.trim() ? owner.name.trim() : null;
  }
  async workspace(actor: UserDto, id: string): Promise<ContactWorkspaceDto> {
    const row = this.db.select({ contact: contacts, company: companies })
      .from(contacts)
      .leftJoin(companies, and(
        eq(contacts.companyPjId, companies.id),
        eq(contacts.tenantId, companies.tenantId),
      ))
      .where(and(
        eq(contacts.id, id),
        eq(contacts.tenantId, actor.tenantId),
        scopeCondition(actor, contacts.ownerId),
      ))
      .get();
    if (!row) throw new NotFoundException({ statusCode: 404, message: 'Contato não encontrado' });

    const contact = toContactDto(
      row.contact,
      row.company ?? null,
      this.ownerName(actor, row.contact.ownerId),
      this.latestTouches(actor, [row.contact.id]).get(row.contact.id) ?? null,
      this.nextFollowUps(actor, [row.contact.id]).get(row.contact.id) ?? null,
    );
    const profileData = await this.profile(actor, id);

    const recipients = this.db.select()
      .from(campaignRecipients)
      .where(eq(campaignRecipients.contactId, id))
      .all();

    // Buscar campanhas para preencher campaignName
    const campaignIds = [...new Set(recipients.map((r) => r.campaignId))];
    const campaignRows = campaignIds.length
      ? this.db.select({ id: campaigns.id, name: campaigns.name })
          .from(campaigns)
          .where(inArray(campaigns.id, campaignIds))
          .all()
      : [];
    const campaignByName = new Map(campaignRows.map((c) => [c.id, c.name]));

    const recipientDtos: ContactCampaignRecipientDto[] = recipients.map((r) => ({
      campaignId: r.campaignId,
      campaignName: campaignByName.get(r.campaignId) ?? '',
      status: r.status as ContactCampaignRecipientDto['status'],
      reviewStatus: r.reviewStatus as ContactCampaignRecipientDto['reviewStatus'],
      sentAt: r.sentAt ?? null,
      deliveredAt: r.deliveredAt ?? null,
      viewedAt: r.viewedAt ?? null,
      repliedAt: r.repliedAt ?? null,
      lastError: r.lastError ?? null,
    }));

    // Eventos de campanha associados aos destinatários do contato
    const recipientIds = recipients.map((r) => r.id);
    const eventRows = recipientIds.length
      ? this.db.select()
          .from(campaignEvents)
          .where(inArray(campaignEvents.recipientId, recipientIds))
          .orderBy(desc(campaignEvents.occurredAt))
          .all()
      : [];
    const eventDtos: ContactCampaignEventDto[] = eventRows.map((e) => ({
      campaignId: e.campaignId,
      campaignName: campaignByName.get(e.campaignId) ?? '',
      event: e.event as ContactCampaignEventDto['event'],
      occurredAt: e.occurredAt,
      source: e.source as ContactCampaignEventDto['source'],
    }));

    // Sinais comerciais derivados de dados existentes (não mock)
    const signals: ContactSignalDto[] = [];
    if (profileData.deals.length > 0) {
      const openDeals = profileData.deals.filter((d) => d.status === 'OPEN');
      const wonDeals = profileData.deals.filter((d) => d.status === 'WON');
      const totalValue = profileData.deals.reduce((sum, d) => sum + d.valueCents, 0);
      signals.push({
        key: 'negocios_abertos',
        label: 'Negócios abertos',
        value: openDeals.length,
        kind: openDeals.length > 0 ? 'positive' : 'neutral',
      });
      if (wonDeals.length > 0) {
        signals.push({
          key: 'negocios_ganhos',
          label: 'Negócios ganhos',
          value: wonDeals.length,
          kind: 'positive',
        });
      }
      signals.push({
        key: 'valor_pipeline',
        label: 'Valor no pipeline',
        value: totalValue,
        kind: totalValue > 0 ? 'positive' : 'neutral',
      });
    }
    if (contact.lastTouch) {
      signals.push({
        key: 'ultimo_toque',
        label: 'Último toque',
        value: contact.lastTouch.channel,
        kind: 'neutral',
      });
    }
    if (contact.nextFollowUp) {
      signals.push({
        key: 'proximo_followup',
        label: 'Próximo follow-up',
        value: contact.nextFollowUp.date,
        kind: 'neutral',
      });
    }
    const repliedRecipients = recipients.filter((r) => r.status === 'replied');
    if (repliedRecipients.length > 0) {
      signals.push({
        key: 'respostas_campanha',
        label: 'Respostas em campanhas',
        value: repliedRecipients.length,
        kind: 'positive',
      });
    }

    // Enriquecimento: dados adicionais existentes (sem inventar campos)
    const enrichment: ContactEnrichmentDto[] = [];
    if (contact.email) enrichment.push({ source: 'CRM', field: 'E-mail', value: contact.email, state: 'available' });
    if (contact.roleTitle) enrichment.push({ source: 'CRM', field: 'Cargo', value: contact.roleTitle, state: 'available' });
    if (contact.origin && contact.origin !== 'Direto') enrichment.push({ source: 'CRM', field: 'Origem', value: contact.origin, state: 'available' });
    if (contact.company) {
      enrichment.push({ source: 'CRM', field: 'Empresa', value: contact.company.razao, state: 'available' });
      if (contact.company.segment) enrichment.push({ source: 'CRM', field: 'Segmento', value: contact.company.segment, state: 'available' });
      if (contact.company.documentType && (contact.company.cnpj ?? contact.company.cpf)) {
        enrichment.push({ source: 'CRM', field: 'Documento empresa', value: contact.company.documentType === 'CNPJ' ? (contact.company.cnpj ?? '') : (contact.company.cpf ?? ''), state: 'available' });
      }
    }
    if (!contact.email && !contact.roleTitle && !contact.company) {
      enrichment.push({ source: 'CRM', field: 'Enriquecimento', value: 'Sem dados adicionais disponíveis', state: 'unavailable' });
    }

    // Contatos associados à mesma empresa (excluindo o próprio lead)
    const associatedContacts: ContactDto[] = [];
    if (contact.companyPjId) {
      const siblings = this.db.select({ contact: contacts, company: companies })
        .from(contacts)
        .leftJoin(companies, and(
          eq(contacts.companyPjId, companies.id),
          eq(contacts.tenantId, companies.tenantId),
        ))
        .where(and(
          eq(contacts.companyPjId, contact.companyPjId),
          eq(contacts.tenantId, actor.tenantId),
          scopeCondition(actor, contacts.ownerId),
        ))
        .all();
      for (const sib of siblings) {
        if (sib.contact.id === id) continue;
        associatedContacts.push(toContactDto(
          sib.contact,
          sib.company ?? null,
          this.ownerName(actor, sib.contact.ownerId),
          null,
          null,
        ));
      }
    }

    const noteRows = this.db.select().from(contactTouches)
      .where(and(
        eq(contactTouches.tenantId, actor.tenantId),
        eq(contactTouches.contactId, id),
        eq(contactTouches.channel, 'Nota'),
      ))
      .orderBy(desc(contactTouches.at), desc(contactTouches.id))
      .all();
    const notes = noteRows
      .filter((note) => note.summary.trim().length > 0)
      .map((note) => ({ id: note.id, text: note.summary, at: note.at }));

    return {
      contact,
      profile: profileData,
      recipients: recipientDtos,
      events: eventDtos,
      signals,
      enrichment,
      associatedContacts,
      notes,
    };
  }


}