import { Inject, Injectable } from '@nestjs/common';
import type { OnboardingProgressDto, UserDto } from '@avantcrm/contracts';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { scopeCondition } from '../crm/data-scope.js';
import { DATABASE, type AppDatabase } from '../database/database.js';
import {
  campaigns,
  channelConnections,
  contacts,
  dealHistory,
  deals,
  funnels,
  invites,
  messageOrigins,
  users,
} from '../database/schema.js';

/* Predicados de onboarding derivados dos dados reais, escopados por tenant + escopo
   do ator (ALL/TEAM/OWN via scopeCondition) + permissão. Endpoint único leve (EXISTS
   indexados) em vez de reutilizar listas: o predicado "negócio movido de etapa" não
   existe em nenhuma lista atual e contar len de lista paginada truncaria. */
@Injectable()
export class OnboardingService {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  getProgress(actor: UserDto): OnboardingProgressDto {
    const hasFunnel = this.db.select({ id: funnels.id }).from(funnels)
      .where(eq(funnels.tenantId, actor.tenantId)).get() !== undefined;
    const hasContact = this.db.select({ id: contacts.id }).from(contacts)
      .where(and(eq(contacts.tenantId, actor.tenantId), scopeCondition(actor, contacts.ownerId)))
      .get() !== undefined;
    const hasDeal = this.db.select({ id: deals.id }).from(deals)
      .where(and(eq(deals.tenantId, actor.tenantId), scopeCondition(actor, deals.ownerId)))
      .get() !== undefined;
    const hasDealMoved = this.db.select({ id: dealHistory.id }).from(dealHistory)
      .innerJoin(deals, and(eq(dealHistory.dealId, deals.id), eq(dealHistory.tenantId, deals.tenantId)))
      .where(and(
        eq(dealHistory.tenantId, actor.tenantId),
        eq(dealHistory.type, 'STAGE'),
        scopeCondition(actor, deals.ownerId),
      )).get() !== undefined;
    // Equipe: 2º+ membro no escopo OU convite INTERNAL pendente/aceito criado pelo ator.
    const hasTeammate = this.db.select({ id: users.id }).from(users)
      .where(and(
        eq(users.tenantId, actor.tenantId),
        sql`${users.id} <> ${actor.id}`,
        scopeCondition(actor, users.id),
      )).get() !== undefined;
    const hasInvite = this.db.select({ id: invites.id }).from(invites)
      .where(and(
        eq(invites.tenantId, actor.tenantId),
        eq(invites.kind, 'INTERNAL'),
        eq(invites.createdById, actor.id),
      )).get() !== undefined;
    // WhatsApp: conexão viva no escopo (status connected, não removida). Sem permissão
    // campaigns.view o predicado é false sem tocar nas tabelas de campanha.
    const canWhatsApp = actor.role.permissions.includes('campaigns.view');
    const whatsappConnected = canWhatsApp && this.db.select({ id: channelConnections.id }).from(channelConnections)
      .where(and(
        eq(channelConnections.tenantId, actor.tenantId),
        eq(channelConnections.status, 'connected'),
        isNull(channelConnections.deletedAt),
        scopeCondition(actor, channelConnections.ownerId),
      )).get() !== undefined;
    // Campanha só conta se já saiu do rascunho/geração: precisa ter sido disparada
    // (running/paused/finished). Campanhas em generating/awaiting_review não valem.
    const hasCampaign = canWhatsApp && this.db.select({ id: campaigns.id }).from(campaigns)
      .where(and(
        eq(campaigns.tenantId, actor.tenantId),
        inArray(campaigns.status, ['running', 'paused', 'finished']),
        scopeCondition(actor, campaigns.ownerId),
      )).get() !== undefined;
    // Inbox: resposta real registrada em messageOrigins (origem humana ou IA),
    // escopada ao tenant e ao ator via actorId. Envio de campanha não conta.
    const hasInboxReply = this.db.select({ id: messageOrigins.id }).from(messageOrigins)
      .where(and(
        eq(messageOrigins.tenantId, actor.tenantId),
        inArray(messageOrigins.origin, ['human', 'ai']),
        scopeCondition(actor, messageOrigins.actorId),
      )).get() !== undefined;
    return {
      hasFunnel,
      hasContact,
      hasDeal,
      hasDealMoved,
      teamInvited: hasTeammate || hasInvite,
      whatsappConnected,
      hasCampaign,
      hasInboxReply,
    };
  }

}
