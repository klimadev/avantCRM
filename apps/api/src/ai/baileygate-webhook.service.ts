import { createHmac, timingSafeEqual } from 'node:crypto';
import { BadRequestException, Inject, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import { newId } from '../common/ids.js';
import { DATABASE, type AppDatabase } from '../database/database.js';
import {
  aiChatState,
  campaignEvents,
  campaignRecipients,
  campaigns,
  channelConnections,
  followUps,
  webhookDeliveries,
} from '../database/schema.js';
import { AiAgentsService, type AiAgentRow } from './ai-agents.service.js';
import { AiRunnerService } from './ai-runner.service.js';

export interface GateMessageLike {
  id?: string;
  chatId?: string;
  fromMe?: boolean;
  timestamp?: number;
  text?: string;
}

export interface BaileygateEnvelope {
  id?: string;
  event?: string;
  instance?: string;
  createdAt?: number;
  data?: GateMessageLike | { instance?: string; isLatest?: boolean; messages?: number };
}

type ConnectionRow = typeof channelConnections.$inferSelect;
type ChatStateRow = typeof aiChatState.$inferSelect;

export function verifyBaileygateSignature(secret: string, rawBody: string, signatureHeader: string | undefined): boolean {
  if (!signatureHeader) return false;
  const expected = `sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`;
  const given = signatureHeader.trim();
  if (given.length !== expected.length) return false;
  try {
    return timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  } catch {
    return false;
  }
}

/**
 * Receiver público do Baileygate (rota `@Public()` + HMAC). Dedup por
 * `x-baileygate-delivery`; cancelamento de follow-ups e pin de agente
 * acontecem na mesma transação da mensagem entrante.
 */
@Injectable()
export class BaileygateWebhookService {
  private readonly logger = new Logger(BaileygateWebhookService.name);

  constructor(
    @Inject(DATABASE) private readonly db: AppDatabase,
    private readonly agents: AiAgentsService,
    private readonly runner: AiRunnerService,
  ) {}

  async handle(rawBody: string, signature: string | undefined, deliveryId: string | undefined): Promise<{ received: true }> {
    let envelope: BaileygateEnvelope;
    try {
      envelope = JSON.parse(rawBody) as BaileygateEnvelope;
    } catch {
      throw new BadRequestException({ statusCode: 400, message: 'Payload inválido' });
    }
    const instance = (envelope.instance ?? '').trim();
    if (!instance) throw new BadRequestException({ statusCode: 400, message: 'Instância ausente' });
    const conns = this.db.select().from(channelConnections)
      .where(and(eq(channelConnections.instance, instance), eq(channelConnections.provider, 'baileygate'), isNull(channelConnections.deletedAt)))
      .all();
    // I1: instance sem unicidade garantida em DBs legados — >1 linha ativa é ambígua, falha fechado.
    if (conns.length !== 1) {
      if (conns.length > 1) this.logger.error(`Webhook ambíguo: ${conns.length} conexões ativas p/ instance ${instance}`);
      throw new UnauthorizedException({ statusCode: 401, message: 'Assinatura inválida' });
    }
    const conn = conns[0]!;
    if (!conn.webhookSecret || !verifyBaileygateSignature(conn.webhookSecret, rawBody, signature)) {
      throw new UnauthorizedException({ statusCode: 401, message: 'Assinatura inválida' });
    }

    const dataForDedup = (envelope.event === 'message' ? (envelope.data as GateMessageLike | undefined) : undefined);
    const providerMsgId = envelope.event === 'message' && dataForDedup?.id ? dataForDedup.id : null;
    // B1: fallback determinístico = data.id (nunca aleatório); retry com novo delivery colide no unique parcial.
    const delivery = (deliveryId ?? envelope.id ?? '').trim() || providerMsgId || newId('whd');
    const now = new Date().toISOString();
    const inserted = this.db.insert(webhookDeliveries).values({
      id: delivery,
      tenantId: conn.tenantId,
      connectionId: conn.id,
      providerMessageId: providerMsgId,
      event: envelope.event ?? '',
      instance,
      receivedAt: now,
      processedAt: null,
      status: 'received',
      error: null,
    }).onConflictDoNothing().returning({ id: webhookDeliveries.id }).get();
    if (!inserted) return { received: true };

    try {
      await this.process(conn, envelope, now);
      this.db.update(webhookDeliveries)
        .set({ status: 'processed', processedAt: new Date().toISOString() })
        .where(eq(webhookDeliveries.id, delivery))
        .run();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Webhook ${envelope.event ?? ''} falhou: ${message}`);
      this.db.update(webhookDeliveries)
        .set({ status: 'failed', processedAt: new Date().toISOString(), error: message.slice(0, 500) })
        .where(eq(webhookDeliveries.id, delivery))
        .run();
    }
    return { received: true };
  }

  private async process(conn: ConnectionRow, envelope: BaileygateEnvelope, now: string): Promise<void> {
    if (envelope.event === 'session.sync') {
      this.logger.log(`session.sync recebido p/ instância ${conn.instance}; recuperação agendada no worker.`);
      return;
    }
    if (envelope.event !== 'message') return;
    const data = envelope.data as GateMessageLike | undefined;
    if (!data || data.fromMe !== false || !data.chatId || !data.id) return;
    // I9: grupo/broadcast nunca dispara IA (evita telefone-lixo e resposta em grupo).
    if (data.chatId.endsWith('@g.us') || data.chatId.endsWith('@broadcast')) return;
    await this.handleIncoming(conn, { id: data.id, chatId: data.chatId, text: data.text }, now);
  }

  /** Caminho único de mensagem entrante (webhook e poll de recuperação). */
  async handleIncoming(
    conn: ConnectionRow,
    data: { id: string; chatId: string; text?: string | undefined },
    now: string,
  ): Promise<void> {
    const { state, mode, duplicate } = this.db.transaction((tx) => {
      const existing = tx.select().from(aiChatState)
        .where(and(eq(aiChatState.connectionId, conn.id), eq(aiChatState.chatId, data.chatId)))
        .get();
      // B1: retry do gate com novo delivery e mesmo data.id — não repina, não cancela, não redispara.
      if (existing?.lastSeenProviderMsgId === data.id) {
        return { state: existing, mode: existing.mode, duplicate: true as const };
      }
      const isNew = !existing;
      let state = existing ?? {
        id: newId('acs'),
        tenantId: conn.tenantId,
        connectionId: conn.id,
        chatId: data.chatId,
        contactId: null,
        agentId: conn.aiAgentId ?? null,
        mode: 'off' as const,
        handoffReason: null,
        lastSeenProviderMsgId: null,
        lastIncomingAt: null,
        createdAt: now,
        updatedAt: now,
      };
      if (isNew) tx.insert(aiChatState).values(state).run();

      tx.update(followUps)
        .set({ status: 'cancelled', cancelledReason: 'cliente respondeu' })
        .where(and(
          eq(followUps.connectionId, conn.id),
          eq(followUps.chatId, data.chatId),
          eq(followUps.status, 'pending'),
        ))
        .run();

      // I2: recipient sent mais recente desambigua envios simultâneos ao mesmo chat.
      const sentRecipient = tx.select({ id: campaignRecipients.id, campaignId: campaignRecipients.campaignId, status: campaignRecipients.status, sentAt: campaignRecipients.sentAt, repliedAt: campaignRecipients.repliedAt })
        .from(campaignRecipients)
        .innerJoin(campaigns, and(eq(campaignRecipients.campaignId, campaigns.id), eq(campaigns.connectionId, conn.id)))
        .where(and(eq(campaignRecipients.chatId, data.chatId), inArray(campaignRecipients.status, ['sent', 'sending'])))
        .orderBy(desc(campaignRecipients.sentAt))
        .limit(1)
        .get();
      let pinnedAgentId: string | null = null;
      if (sentRecipient) {
        // Primeira resposta grava repliedAt; nunca sobrescreve uma já existente.
        tx.update(campaignRecipients)
          .set({ status: 'replied', ...(sentRecipient.repliedAt === null ? { repliedAt: now } : {}) })
          .where(eq(campaignRecipients.id, sentRecipient.id))
          .run();
        tx.insert(campaignEvents).values({
          id: newId('cev'),
          tenantId: conn.tenantId,
          connectionId: conn.id,
          campaignId: sentRecipient.campaignId,
          recipientId: sentRecipient.id,
          providerMessageId: data.id,
          event: 'replied',
          source: 'webhook',
          occurredAt: now,
          payload: null,
        }).onConflictDoNothing().run();
        const campaign = tx.select().from(campaigns).where(eq(campaigns.id, sentRecipient.campaignId)).get();
        if (campaign?.replyAiAgentId) pinnedAgentId = campaign.replyAiAgentId;
      }

      const patch: Partial<ChatStateRow> = {
        lastSeenProviderMsgId: data.id,
        lastIncomingAt: now,
        updatedAt: now,
      };
      // I2: pin de campanha só reativa IA em conversa nova ou `off` automático anterior ao envio.
      // Nunca sobrescreve handoff/human (humano assumiu) nem off manual posterior ao sent_at.
      const manualAfterSend = Boolean(
        sentRecipient?.sentAt && state.updatedAt > sentRecipient.sentAt && (state.mode === 'handoff' || state.mode === 'human' || state.mode === 'off'),
      );
      const mayPinAi = pinnedAgentId && (isNew || state.mode === 'ai' || (state.mode === 'off' && !manualAfterSend));
      if (mayPinAi) {
        patch.agentId = pinnedAgentId;
        patch.mode = 'ai';
        patch.handoffReason = null;
      } else if (isNew && !sentRecipient && conn.aiAgentId && !state.contactId) {
        patch.agentId = conn.aiAgentId;
        patch.mode = 'ai';
      }
      tx.update(aiChatState).set(patch).where(eq(aiChatState.id, state.id)).run();
      state = { ...state, ...patch };

      return { state, mode: state.mode, duplicate: false as const };
    });

    if (duplicate || mode !== 'ai' || !state.agentId) return;
    const agent: AiAgentRow | null = this.agents.getEnabledAgent(state.agentId, conn.tenantId);
    if (!agent) return;
    const owner = this.agents.userDtoById(agent.ownerId);
    void this.runner.run(
      {
        agent, connectionId: conn.id, chatId: state.chatId, contactId: state.contactId, stateId: state.id,
        providerMsgId: data.id, triggerText: data.text,
      },
      owner,
    ).catch((error: unknown) => {
      this.logger.error(`Runner falhou (chat ${state.chatId}): ${error instanceof Error ? error.message : String(error)}`);
    });
  }
}
