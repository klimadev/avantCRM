import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { and, asc, desc, eq, isNull, lte } from 'drizzle-orm';
import { DATABASE, type AppDatabase } from '../database/database.js';
import {
  aiChatState,
  channelConnections,
  followUps,
} from '../database/schema.js';
import { InboxService } from '../inbox/inbox.service.js';
import { AiAgentsService } from './ai-agents.service.js';
import { BaileygateWebhookService } from './baileygate-webhook.service.js';
import { isTestConnectionRow } from './ai-test-connection.js';

type ConnectionRow = typeof channelConnections.$inferSelect;
type FollowUpRow = typeof followUps.$inferSelect;

const TICK_MS = 10_000;
const MAX_FOLLOWUP_ATTEMPTS = 3;
const RECOVERY_LIMIT_PER_CONNECTION = 50;

/**
 * Worker da IA (single-process, mesmo padrão de `campaigns.worker.ts`):
 * envia follow-ups vencidos com chave de idempotência determinística e
 * recupera mensagens perdidas do webhook via poll dos chats do gate.
 * Desabilitado em teste (`NODE_ENV=test`) ou com `AI_WORKER_DISABLED=1`.
 */
@Injectable()
export class AiWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AiWorker.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    @Inject(DATABASE) private readonly db: AppDatabase,
    private readonly inbox: InboxService,
    private readonly agents: AiAgentsService,
    private readonly webhook: BaileygateWebhookService,
  ) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test' || process.env.AI_WORKER_DISABLED === '1') {
      this.logger.log('AiWorker desabilitado (NODE_ENV=test ou AI_WORKER_DISABLED=1).');
      return;
    }
    this.timer = setInterval(() => {
      void this.tick();
    }, TICK_MS);
    this.timer.unref?.();
    void this.tick();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer ?? undefined);
    this.timer = null;
  }

  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.processDueFollowUps();
      await this.recoverMissedMessages();
    } catch (error) {
      this.logger.error(`AiWorker tick falhou: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      this.running = false;
    }
  }

  private async processDueFollowUps(): Promise<void> {
    const now = new Date();
    const due = this.db.select().from(followUps)
      .where(and(eq(followUps.status, 'pending'), lte(followUps.runAt, now.toISOString())))
      .orderBy(asc(followUps.runAt))
      .limit(20)
      .all();
    for (const followUp of due) {
      await this.sendFollowUp(followUp);
    }
  }

  private async sendFollowUp(followUp: FollowUpRow): Promise<void> {
    // I4: claim atômico pending→sending; cancel durante o envio não é sobrescrito.
    const claimed = this.db.update(followUps)
      .set({ status: 'sending' })
      .where(and(eq(followUps.id, followUp.id), eq(followUps.status, 'pending')))
      .returning({ id: followUps.id })
      .get();
    if (!claimed) return;
    const onlyIfSending = and(eq(followUps.id, followUp.id), eq(followUps.status, 'sending'));
    const conn = this.db.select().from(channelConnections)
      .where(and(eq(channelConnections.id, followUp.connectionId), isNull(channelConnections.deletedAt)))
      .get();
    if (!conn) {
      this.db.update(followUps)
        .set({ status: 'failed', attempts: followUp.attempts + 1, cancelledReason: 'conexão não encontrada' })
        .where(onlyIfSending)
        .run();
      return;
    }
    // Follow-up de teste: o retorno é real no CRM (agenda/contato), mas nunca
    // sai ao WhatsApp — a conexão sintética não tem gate. Marca como entregue.
    if (isTestConnectionRow(conn)) {
      this.db.update(followUps)
        .set({ status: 'sent', sentAt: new Date().toISOString(), attempts: followUp.attempts + 1, cancelledReason: 'contato de teste — retorno não enviado ao WhatsApp' })
        .where(onlyIfSending)
        .run();
      return;
    }
    try {
      const owner = this.agents.userDtoById(followUp.createdBy);
      await this.inbox.sendText(owner, conn.id, followUp.chatId, {
        text: followUp.message,
        idempotencyKey: followUp.idempotencyKey ?? `followup:${followUp.id}`,
        origin: 'ai',
        actorId: followUp.createdBy,
      });
      const sent = this.db.update(followUps)
        .set({ status: 'sent', sentAt: new Date().toISOString(), attempts: followUp.attempts + 1 })
        .where(onlyIfSending)
        .returning({ id: followUps.id })
        .get();
      if (!sent) this.logger.warn(`Follow-up ${followUp.id} cancelado durante o envio; status preservado.`);
    } catch (error) {
      const attempts = followUp.attempts + 1;
      const message = error instanceof Error ? error.message : String(error);
      if (attempts >= MAX_FOLLOWUP_ATTEMPTS) {
        this.db.update(followUps)
          .set({ status: 'failed', attempts, cancelledReason: message.slice(0, 500) })
          .where(onlyIfSending)
          .run();
        this.logger.error(`Follow-up ${followUp.id} falhou após ${attempts} tentativas: ${message}`);
      } else {
        this.db.update(followUps)
          .set({ status: 'pending', attempts, cancelledReason: message.slice(0, 500) })
          .where(onlyIfSending)
          .run();
        this.logger.warn(`Follow-up ${followUp.id} falhou (tentativa ${attempts}): ${message}`);
      }
    }
  }

  private async recoverMissedMessages(): Promise<void> {
    const states = this.db.select().from(aiChatState)
      .where(eq(aiChatState.mode, 'ai'))
      .orderBy(desc(aiChatState.updatedAt))
      .limit(100)
      .all();
    const byConnection = new Map<string, typeof states>();
    for (const state of states) {
      const list = byConnection.get(state.connectionId) ?? [];
      list.push(state);
      byConnection.set(state.connectionId, list);
    }
    for (const [connectionId, connectionStates] of byConnection) {
      const conn = this.db.select().from(channelConnections)
        .where(and(eq(channelConnections.id, connectionId), isNull(channelConnections.deletedAt)))
        .get();
      if (!conn?.apiKeyEncrypted) continue;
      await this.recoverConnection(conn, connectionStates);
    }
  }

  private async recoverConnection(conn: ConnectionRow, states: Array<typeof aiChatState.$inferSelect>): Promise<void> {
    for (const state of states) {
      try {
        const page = await this.inbox.listMessages(
          this.agents.userDtoById(conn.ownerId),
          conn.id,
          state.chatId,
          { limit: RECOVERY_LIMIT_PER_CONNECTION },
        );
        const incoming = page.messages.filter((message) => !message.fromMe);
        if (incoming.length === 0) continue;
        const latest = [...incoming].sort((a, b) => b.timestamp - a.timestamp)[0]!;
        if (state.lastSeenProviderMsgId === latest.id) continue;
        await this.webhook.handleIncoming(conn, { id: latest.id, chatId: state.chatId }, new Date().toISOString());
      } catch (error) {
        this.logger.debug?.(`Recuperação falhou p/ chat ${state.chatId}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }

  /** Registro de webhook no gate (chamado pelo enable do controller). */
  async ensureWebhook(conn: ConnectionRow): Promise<void> {
    if (!conn.webhookSecret) {
      this.db.update(channelConnections)
        .set({ webhookSecret: randomUUID() })
        .where(eq(channelConnections.id, conn.id))
        .run();
    }
    const fresh = this.db.select().from(channelConnections).where(eq(channelConnections.id, conn.id)).get();
    if (!fresh?.webhookSecret || !fresh.apiKeyEncrypted) return;
    try {
      const existing = await this.inbox.baileygate<Array<{ id: string; url?: string }>>(
        fresh,
        `/v1/webhooks?instance=${encodeURIComponent(fresh.instance)}`,
      );
      const already = Array.isArray(existing) && existing.some((hook) => typeof hook.url === 'string' && hook.url.includes('/ai/baileygate'));
      if (already) return;
      const base = (process.env.PUBLIC_BASE_URL ?? process.env.APP_ORIGIN ?? '').replace(/\/+$/, '');
      if (!base) {
        this.logger.warn('PUBLIC_BASE_URL/APP_ORIGIN ausente — webhook do gate não registrado (poll assume).');
        return;
      }
      await this.inbox.baileygate(fresh, '/v1/webhooks', {
        method: 'POST',
        body: {
          url: `${base}/api/ai/baileygate`,
          secret: fresh.webhookSecret,
          events: ['message', 'session.sync'],
          instance: fresh.instance,
        },
      });
    } catch (error) {
      this.logger.warn(`ensureWebhook falhou p/ ${conn.instance}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
