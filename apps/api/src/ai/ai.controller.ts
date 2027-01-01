import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type {
  AgendaItemDto,
  AiAgentDto,
  AiChatStateDto,
  AiCopilotActionInput,
  AiCopilotResultDto,
  AiSimulationInput,
  AiSimulationResultDto,
  AiKnowledgeUploadResultDto,
  ChannelConnectionDto,
  ChatStatesQueryInput,
  CreateAiAgentInput,
  CreateFollowUpInput,
  FollowUpDto,
  UpdateAiAgentInput,
} from '@avantcrm/contracts';
import type { UserDto } from '@avantcrm/contracts';
import {
  aiCopilotActionSchema,
  aiSimulationSchema,
  chatStatesQuerySchema,
  createAiAgentSchema,
  createContactFromChatSchema,
  createFollowUpSchema,
  setAiChatModeSchema,
  setConnectionAiAgentSchema,
  updateAiAgentSchema,
} from '@avantcrm/contracts';
import type { Request } from 'express';
import { Public } from '../auth/public.js';
import { CurrentUser } from '../auth/current-user.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { RequirePermission } from '../common/require-permission.decorator.js';
import { RequirePermissionGuard } from '../common/require-permission.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { OriginGuard } from '../common/origin.guard.js';
import { AiAgentsService } from './ai-agents.service.js';
import { AiCopilotService } from './ai-copilot.service.js';
import { InboxService } from '../inbox/inbox.service.js';
import { AiChatsService } from './ai-chats.service.js';
import { AiSimulationService } from './ai-simulation.service.js';
import { AiWorker } from './ai.worker.js';
import { BaileygateWebhookService } from './baileygate-webhook.service.js';
import { extractKnowledgeText } from './knowledge.js';

const KB_UPLOAD_MAX_BYTES = 15 * 1024 * 1024;
const KB_ACCEPTED_MIME: Record<string, true> = {
  'application/pdf': true,
  'application/msword': true,
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': true,
  'text/plain': true,
};

@Controller()
@UseGuards(AuthGuard, RequirePermissionGuard)
export class AiController {
  constructor(
    private readonly agents: AiAgentsService,
    private readonly chats: AiChatsService,
    private readonly webhook: BaileygateWebhookService,
    private readonly worker: AiWorker,
    private readonly inbox: InboxService,
    private readonly copilot: AiCopilotService,
    private readonly simulation: AiSimulationService,
  ) {}

  @Post('ai/baileygate')
  @Public()
  @HttpCode(200)
  async receiveBaileygate(
    @Req() request: Request & { rawBody?: Buffer },
    @Body() _body: unknown,
  ): Promise<{ received: true }> {
    const raw = request.rawBody ? request.rawBody.toString('utf8') : JSON.stringify(_body ?? {});
    const signature = request.headers['x-baileygate-signature'];
    const delivery = request.headers['x-baileygate-delivery'];
    return this.webhook.handle(raw, typeof signature === 'string' ? signature : undefined, typeof delivery === 'string' ? delivery : undefined);
  }

  @Get('ai/agents')
  @RequirePermission('ia.manage')
  listAgents(@CurrentUser() actor: UserDto): AiAgentDto[] {
    return this.agents.list(actor);
  }

  @Post('ai/agents')
  @RequirePermission('ia.manage')
  @UseGuards(OriginGuard)
  createAgent(
    @CurrentUser() actor: UserDto,
    @Body(new ZodValidationPipe(createAiAgentSchema)) input: CreateAiAgentInput,
  ): AiAgentDto {
    return this.agents.create(actor, input);
  }

  @Patch('ai/agents/:id')
  @RequirePermission('ia.manage')
  @UseGuards(OriginGuard)
  updateAgent(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateAiAgentSchema)) input: UpdateAiAgentInput,
  ): AiAgentDto {
    return this.agents.update(actor, id, input);
  }

  @Delete('ai/agents/:id')
  @RequirePermission('ia.manage')
  @UseGuards(OriginGuard)
  removeAgent(@CurrentUser() actor: UserDto, @Param('id') id: string): AiAgentDto {
    return this.agents.remove(actor, id);
  }

  @Post('ai/agents/:id/knowledge')
  @RequirePermission('ia.manage')
  @UseGuards(OriginGuard)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: KB_UPLOAD_MAX_BYTES } }))
  async uploadKnowledge(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @UploadedFile() file: { buffer: Buffer; size: number; mimetype: string; originalname: string } | undefined,
  ): Promise<AiKnowledgeUploadResultDto> {
    if (!file) throw new BadRequestException({ statusCode: 400, message: 'Arquivo não enviado' });
    if (!KB_ACCEPTED_MIME[file.mimetype] && !/\.(pdf|docx?|txt)$/i.test(file.originalname)) {
      throw new BadRequestException({ statusCode: 400, message: 'Formato não suportado (PDF, DOCX ou TXT)' });
    }
    let text: string;
    try {
      text = await extractKnowledgeText(file.buffer, file.mimetype, file.originalname);
    } catch (error) {
      throw new BadRequestException({ statusCode: 400, message: error instanceof Error ? error.message : 'Não foi possível ler o arquivo' });
    }
    if (!text.trim()) throw new BadRequestException({ statusCode: 400, message: 'Nenhum texto extraído do arquivo' });
    return this.agents.setKnowledgeText(actor, id, text, file.originalname || 'arquivo');
  }

  @Delete('ai/agents/:id/knowledge')
  @RequirePermission('ia.manage')
  @UseGuards(OriginGuard)
  clearKnowledge(@CurrentUser() actor: UserDto, @Param('id') id: string): AiAgentDto {
    return this.agents.clearKnowledge(actor, id);
  }

  @Patch('ai/connections/:connectionId')
  @RequirePermission('ia.manage')
  @UseGuards(OriginGuard)
  async setConnectionAgent(
    @CurrentUser() actor: UserDto,
    @Param('connectionId') connectionId: string,
    @Body(new ZodValidationPipe(setConnectionAiAgentSchema)) input: { agentId: string | null },
  ): Promise<ChannelConnectionDto> {
    if (input.agentId) this.agents.resolveAgentForOwner(input.agentId, actor.id);
    const dto = this.inbox.setConnectionAiAgent(actor, connectionId, input.agentId);
    if (input.agentId) {
      const conn = this.inbox.connectionOrThrow(actor, connectionId);
      void this.worker.ensureWebhook(conn);
    }
    return dto;
  }

  @Get('ai/chats/:connectionId/:chatId/state')
  @RequirePermission('ia.use')
  getChatState(
    @CurrentUser() actor: UserDto,
    @Param('connectionId') connectionId: string,
    @Param('chatId') chatId: string,
  ): AiChatStateDto {
    return this.chats.getState(actor, connectionId, decodeURIComponent(chatId));
  }

  @Get('ai/chats/states')
  @RequirePermission('ia.use')
  listChatStates(
    @CurrentUser() actor: UserDto,
    @Query(new ZodValidationPipe(chatStatesQuerySchema)) query: ChatStatesQueryInput,
  ): { states: AiChatStateDto[] } {
    const states = this.chats.getStates(actor, query.connectionId, query.chatIds);
    return { states };
  }

  @Post('ai/chats/:connectionId/:chatId/copilot')
  @RequirePermission('ia.use')
  @UseGuards(OriginGuard)
  copilotChat(
    @CurrentUser() actor: UserDto,
    @Param('connectionId') connectionId: string,
    @Param('chatId') chatId: string,
    @Body(new ZodValidationPipe(aiCopilotActionSchema)) input: AiCopilotActionInput,
  ): Promise<AiCopilotResultDto> {
    return this.copilot.copilot(actor, connectionId, decodeURIComponent(chatId), input);
  }

  /** Teste da IA no inbox: conversa de teste com efeitos reais no contato de teste, sem WhatsApp — ver AiSimulationService. */
  @Post('ai/simulate')
  @RequirePermission('ia.use')
  @UseGuards(OriginGuard)
  simulateChat(
    @CurrentUser() actor: UserDto,
    @Body(new ZodValidationPipe(aiSimulationSchema)) input: AiSimulationInput,
  ): Promise<AiSimulationResultDto> {
    return this.simulation.simulate(actor, input);
  }

  @Patch('ai/chats/:connectionId/:chatId/mode')
  @RequirePermission('ia.manage')
  @UseGuards(OriginGuard)
  setChatMode(
    @CurrentUser() actor: UserDto,
    @Param('connectionId') connectionId: string,
    @Param('chatId') chatId: string,
    @Body(new ZodValidationPipe(setAiChatModeSchema)) input: { mode: AiChatStateDto['mode']; agentId?: string | null },
  ): AiChatStateDto {
    return this.chats.setMode(actor, connectionId, decodeURIComponent(chatId), input.mode, input.agentId ?? null);
  }

  @Post('ai/chats/:connectionId/:chatId/contact')
  @RequirePermission('ia.use')
  @UseGuards(OriginGuard)
  createContactFromChat(
    @CurrentUser() actor: UserDto,
    @Param('connectionId') connectionId: string,
    @Param('chatId') chatId: string,
    @Body(new ZodValidationPipe(createContactFromChatSchema)) input: { name: string; phone: string; type: 'Lead' | 'Cliente' },
  ): Promise<AiChatStateDto> {
    return this.chats.createContactFromChat(actor, connectionId, decodeURIComponent(chatId), input);
  }

  @Post('ai/follow-ups')
  @RequirePermission('ia.use')
  @UseGuards(OriginGuard)
  createFollowUp(
    @CurrentUser() actor: UserDto,
    @Body(new ZodValidationPipe(createFollowUpSchema)) input: CreateFollowUpInput,
  ): FollowUpDto {
    return this.chats.createFollowUp(actor, input);
  }

  @Get('ai/follow-ups')
  @RequirePermission('ia.use')
  listFollowUps(@CurrentUser() actor: UserDto): FollowUpDto[] {
    return this.chats.listFollowUps(actor);
  }

  @Delete('ai/follow-ups/:id')
  @RequirePermission('ia.use')
  @UseGuards(OriginGuard)
  cancelFollowUp(@CurrentUser() actor: UserDto, @Param('id') id: string): FollowUpDto {
    return this.chats.cancelFollowUp(actor, id);
  }

  @Get('agenda')
  @RequirePermission('ia.use')
  agenda(
    @CurrentUser() actor: UserDto,
    @Query('date') date?: string,
    @Query('month') month?: string,
  ): AgendaItemDto[] {
    if (!date && !month) throw new BadRequestException({ statusCode: 400, message: 'Informe date ou month' });
    return this.chats.agenda(actor, date ?? '', month);
  }
}
