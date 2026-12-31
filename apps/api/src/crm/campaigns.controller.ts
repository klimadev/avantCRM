import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  campaignRecipientsQuerySchema,
  createCampaignFromContactsSchema,
  createCampaignFromCsvSchema,
  createChannelConnectionSchema,
  generatePendingMessagesSchema,
  generateRecipientMessageSchema,
  generateBulkMessagesSchema,
  reviewRecipientSchema,
  updateCampaignSchema,
  type ApproveAllRecipientsResult,
  type CampaignDto,
  type GenerateBulkMessagesInput,
  type GenerateBulkMessagesResult,
  type CampaignRecipientsQuery,
  type ChannelConnectionDto,
  type CreateCampaignResult,
  type CreateChannelConnectionInput,
  type CampaignRecipientDto,
  type GeneratePendingMessagesInput,
  type GenerateRecipientMessageInput,
  type ReviewRecipientInput,
  type RecipientPage,
  type UpdateCampaignInput,
  type UserDto,
  type CampaignEventDto,
  type CampaignFunnelMetricsDto,
} from '@avantcrm/contracts';
import { AuthGuard } from '../auth/auth.guard.js';
import { RequirePermission } from '../common/require-permission.decorator.js';
import { RequirePermissionGuard } from '../common/require-permission.guard.js';
import { z } from 'zod';
import { CurrentUser } from '../auth/current-user.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { CampaignsService } from './campaigns.service.js';
const campaignEventsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(50),
});


@Controller('channel-connections')
@UseGuards(AuthGuard, RequirePermissionGuard)
export class ChannelConnectionsController {
  constructor(private readonly campaigns: CampaignsService) {}

  @Get()
  @RequirePermission('campaigns.view')
  list(@CurrentUser() actor: UserDto): Promise<ChannelConnectionDto[]> {
    return this.campaigns.listConnections(actor);
  }

  @Post()
  @RequirePermission('campaigns.manage')
  create(
    @CurrentUser() actor: UserDto,
    @Body(new ZodValidationPipe(createChannelConnectionSchema)) input: CreateChannelConnectionInput,
  ): Promise<ChannelConnectionDto> {
    return this.campaigns.createConnection(actor, input);
  }
}

@Controller('campaigns')
@UseGuards(AuthGuard, RequirePermissionGuard)
export class CampaignsController {
  constructor(private readonly campaigns: CampaignsService) {}

  @Post('csv-preview')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  previewCsv(
    @UploadedFile() file: { buffer: Buffer; size: number } | undefined,
  ): Promise<{ headers: string[]; rows: Record<string, string>[] }> {
    return this.campaigns.previewCsv(file);
  }

  @Post()
  @RequirePermission('campaigns.manage')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  create(
    @CurrentUser() actor: UserDto,
    @UploadedFile() file: { buffer: Buffer; size: number } | undefined,
    @Body() body: unknown,
  ): Promise<CreateCampaignResult> {
    if ((body as { sourceType?: unknown } | null)?.sourceType === 'csv') {
      const input = new ZodValidationPipe(createCampaignFromCsvSchema).transform(body);
      return this.campaigns.createFromCsv(actor, input, file);
    }
    const input = new ZodValidationPipe(createCampaignFromContactsSchema).transform(body);
    return this.campaigns.createFromContacts(actor, input);
  }

  @Get()
  @RequirePermission('campaigns.view')
  list(@CurrentUser() actor: UserDto): Promise<CampaignDto[]> {
    return this.campaigns.listCampaigns(actor);
  }

  @Get(':id')
  @RequirePermission('campaigns.view')
  get(@CurrentUser() actor: UserDto, @Param('id') id: string): Promise<CampaignDto> {
    return this.campaigns.getCampaign(actor, id);
  }

  @Patch(':id')
  @RequirePermission('campaigns.manage')
  update(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateCampaignSchema)) input: UpdateCampaignInput,
  ): Promise<CampaignDto> {
    return this.campaigns.updateCampaign(actor, id, input);
  }

  @Delete(':id')
  @RequirePermission('campaigns.manage')
  @HttpCode(204)
  async remove(@CurrentUser() actor: UserDto, @Param('id') id: string): Promise<void> {
    await this.campaigns.remove(actor, id);
  }

  @Post(':id/pause')
  @RequirePermission('campaigns.manage')
  pause(@CurrentUser() actor: UserDto, @Param('id') id: string): Promise<CampaignDto> {
    return this.campaigns.pauseCampaign(actor, id);
  }

  @Post(':id/resume')
  @RequirePermission('campaigns.manage')
  resume(@CurrentUser() actor: UserDto, @Param('id') id: string): Promise<CampaignDto> {
    return this.campaigns.resumeCampaign(actor, id);
  }

  @Post(':id/recipients/:recipientId/generate')
  @RequirePermission('campaigns.manage')
  generateRecipient(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Param('recipientId') recipientId: string,
    @Body(new ZodValidationPipe(generateRecipientMessageSchema)) input: GenerateRecipientMessageInput,
  ): Promise<CampaignRecipientDto> {
    return this.campaigns.generateRecipientMessage(actor, id, recipientId, input.aiAgentId);
  }

  @Post(':id/generate-pending')
  @RequirePermission('campaigns.manage')
  generatePending(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(generatePendingMessagesSchema)) input: GeneratePendingMessagesInput,
  ): Promise<{ generated: number; failed: number }> {
    return this.campaigns.generatePendingMessages(actor, id, input.aiAgentId, input.limit ?? 50);
  }

  @Post(':id/generate-bulk')
  @RequirePermission('campaigns.manage')
  generateBulk(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(generateBulkMessagesSchema)) input: GenerateBulkMessagesInput,
  ): Promise<GenerateBulkMessagesResult> {
    return this.campaigns.generateBulkRecipientMessages(actor, id, {
      scope: input.scope,
      aiAgentId: input.aiAgentId,
      limit: input.limit,
      concurrency: input.concurrency,
    });
  }

  @Post(':id/generate-bulk/cancel')
  @RequirePermission('campaigns.manage')
  async cancelBulk(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
  ): Promise<{ aborted: boolean }> {
    return this.campaigns.cancelBulkRecipientMessages(id, actor);
  }

  @Post(':id/approve-all')
  @RequirePermission('campaigns.manage')
  approveAll(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
  ): Promise<ApproveAllRecipientsResult> {
    return this.campaigns.approveAllRecipients(actor, id);
  }

  @Patch(':id/recipients/:recipientId/review')
  @RequirePermission('campaigns.manage')
  reviewRecipient(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Param('recipientId') recipientId: string,
    @Body(new ZodValidationPipe(reviewRecipientSchema)) input: ReviewRecipientInput,
  ): Promise<CampaignRecipientDto> {
    return this.campaigns.reviewRecipient(actor, id, recipientId, input);
  }

  @Get(':id/recipients')
  @RequirePermission('campaigns.view')
  getRecipients(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Query(new ZodValidationPipe(campaignRecipientsQuerySchema)) query: CampaignRecipientsQuery,
  ): Promise<RecipientPage> {
    return this.campaigns.getRecipients(actor, id, query);
  }

  @Post(':id/sync-replies')
  @RequirePermission('campaigns.manage')
  async syncReplies(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
  ): Promise<{ synced: number; updated: number }> {
    return this.campaigns.syncReplies(actor, id);
  }
  @Get(':id/events')
  @RequirePermission('campaigns.view')
  listEvents(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Query(new ZodValidationPipe(campaignEventsQuerySchema)) query: { limit: number },
  ): Promise<CampaignEventDto[]> {
    return this.campaigns.listCampaignEvents(actor, id, query);
  }

  @Get(':id/funnel')
  @RequirePermission('campaigns.view')
  funnelMetrics(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
  ): Promise<CampaignFunnelMetricsDto> {
    return this.campaigns.getFunnelMetrics(actor, id);
  }
}