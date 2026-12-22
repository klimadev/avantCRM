import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { campaignRecipients, campaigns, channelConnections } from '../database/schema.js';
import { CampaignsService } from './campaigns.service.js';

class MissingTemplateVariableError extends Error {}

@Injectable()
export class CampaignsWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CampaignsWorker.name);
  private interval: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    @Inject(DATABASE) private readonly db: AppDatabase,
    private readonly campaignsService: CampaignsService,
  ) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test' || process.env.CAMPAIGN_WORKER_ENABLED === 'false') {
      this.logger.log('Campaigns worker disabled');
      return;
    }

    this.logger.log('Starting campaigns worker');
    this.interval = setInterval(() => void this.runOnce(), 10_000);
    this.interval.unref();
    void this.recoverAndRun();
  }

  private async recoverAndRun(): Promise<void> {
    try {
      const recovered = await this.campaignsService.recoverStuckSending();
      if (recovered > 0) this.logger.warn(`Marked ${recovered} interrupted sends as uncertain`);
      await this.runOnce();
    } catch (error) {
      this.logger.error('Campaigns worker recovery failed', error);
    }
  }

  async runOnce(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      // Handle generating campaigns first (AI message generation)
      await this.processGeneratingCampaigns();
      // Then handle sending for running campaigns
      const runnable = await this.campaignsService.getRunnableCampaigns();
      for (const campaign of runnable) {
        try {
          await this.processCampaign(campaign);
        } catch (error) {
          this.logger.error(`Campaign ${campaign.id} failed`, error);
        }
      }
    } finally {
      this.running = false;
    }
  }

  private async processCampaign(
    campaign: typeof campaigns.$inferSelect & { connection: typeof channelConnections.$inferSelect },
  ): Promise<void> {
    const apiKey = await this.campaignsService.getConnectionApiKey(campaign.connection.id);
    const baseUrl = campaign.connection.baseUrl.replace(/\/$/, '');
    const isAi = campaign.sendMode === 'ai';
    if (!isAi && campaign.messageVariants.length === 0) throw new Error('Campanha sem variantes de mensagem');
    // Modo IA (auto e revisão obrigatória): gera o texto de cada destinatário antes de reservar/enviar.
    // Revisão obrigatória nunca chega a reservar sem approve (trava também em reservePendingForSending).
    if (isAi) {
      try { await this.campaignsService.generatePendingForWorker(campaign.id, campaign.dailyLimit); }
      catch (error) { this.logger.warn(`Geração IA da campanha ${campaign.id} falhou: ${error instanceof Error ? error.message : String(error)}`); }
    }

    while (campaign.status === 'running') {
      const [recipient] = await this.campaignsService.reservePendingForSending(campaign.id, 1);
      if (!recipient) break;

      const variant = isAi ? 'IA' : campaign.messageVariants[Math.floor(Math.random() * campaign.messageVariants.length)]!;
      try {
        const rendered = isAi
          ? (recipient.renderedMessage ?? recipient.aiMessage ?? '')
          : this.renderMessage(variant, recipient.context);
        if (isAi && !rendered.trim()) throw new Error('Mensagem IA ausente para o destinatário');
        this.db.update(campaignRecipients)
          .set({ chosenVariant: variant, renderedMessage: rendered, lastError: null })
          .where(and(eq(campaignRecipients.id, recipient.id), eq(campaignRecipients.status, 'sending')))
          .run();

        const response = await fetch(`${baseUrl}/v1/instances/${campaign.connection.instance}/messages`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'Idempotency-Key': recipient.id },
          body: JSON.stringify({ chatId: recipient.chatId, text: rendered }),
          signal: AbortSignal.timeout(30_000),
        });

        if (response.status === 429) {
          const header = Number(response.headers.get('Retry-After') ?? '60');
          const retryAfter = Number.isFinite(header) && header >= 0 ? header : 60;
          await this.campaignsService.blockCampaign(campaign.id, retryAfter);
          this.db.update(campaignRecipients)
            .set({ status: 'pending', lastError: `Canal limitou os envios; nova tentativa após ${retryAfter}s` })
            .where(and(eq(campaignRecipients.id, recipient.id), eq(campaignRecipients.status, 'sending')))
            .run();
          return;
        }

        if (!response.ok) {
          const errorText = await response.text().catch(() => 'Unknown error');
          if (response.status === 422 && /UNREACHABLE_TARGET/i.test(errorText)) {
            await this.campaignsService.markSkipped(recipient.id, 'Número não existe no WhatsApp (UNREACHABLE_TARGET)');
            continue;
          }
          await this.campaignsService.markFailed(recipient.id, `HTTP ${response.status}: ${errorText}`);
          continue;
        }

        const result: unknown = await response.json().catch(() => null);
        let providerMessageId: string | null = null;
        if (result && typeof result === 'object') {
          const body = result as Record<string, unknown>;
          const key = body.key && typeof body.key === 'object'
            ? (body.key as Record<string, unknown>).id
            : undefined;
          const message = body.message && typeof body.message === 'object'
            ? (body.message as Record<string, unknown>).id
            : undefined;
          const candidate = body.id ?? body.messageId ?? key ?? message;
          if (typeof candidate === 'string') providerMessageId = candidate;
        }

        await this.campaignsService.markSent(recipient.id, providerMessageId, variant, rendered);
        await this.campaignsService.incrementDailySent(campaign.id, campaign.timezone);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        const safeMessage = error instanceof MissingTemplateVariableError
          ? message
          : `Resultado do envio incerto; não reenviado automaticamente: ${message}`;
        await this.campaignsService.markFailed(recipient.id, safeMessage);
      }
    }

    await this.campaignsService.checkAndUpdateCampaignStatus(campaign.id);
  }

  private async processGeneratingCampaigns(): Promise<void> {
    const generatingCampaigns = await this.campaignsService.getGeneratingCampaigns();
    for (const campaign of generatingCampaigns) {
      try {
        // Generate messages for all pending recipients
        await this.campaignsService.generatePendingForWorker(campaign.id, campaign.dailyLimit);
        
        // After generation, transition status based on review mode
        const reviewMode = campaign.reviewMode;
        const nextStatus = (reviewMode === 'auto' ? 'running' : 'awaiting_review') as 'running' | 'awaiting_review';
        
        await this.db.update(campaigns)
          .set({ status: nextStatus, updatedAt: new Date().toISOString() })
          .where(eq(campaigns.id, campaign.id))
          .run();
        
        this.logger.log(`Campaign ${campaign.id} transitioned from generating to ${nextStatus}`);
      } catch (error) {
        this.logger.error(`Generating campaign ${campaign.id} failed`, error);
        // Mark campaign as failed/running? Keep as generating for retry
      }
    }
  }

  private renderMessage(template: string, context: Record<string, string>): string {
    const missing = new Set<string>();
    const rendered = template.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (placeholder, rawKey: string) => {
      const key = rawKey.trim();
      const value = context[key];
      if (value === undefined) {
        missing.add(key);
        return placeholder;
      }
      return value;
    });
    if (missing.size > 0) throw new MissingTemplateVariableError(`Variáveis ausentes: ${[...missing].join(', ')}`);
    return rendered;
  }

  onModuleDestroy(): void {
    if (this.interval) clearInterval(this.interval);
    this.interval = null;
  }
}
