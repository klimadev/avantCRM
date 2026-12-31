import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import {
  editInboxMessageSchema,
  inboxReadSchema,
  sendInboxMessageSchema,
  type ChannelConnectionDto,
  type InboxChatsPageDto,
  type InboxGroupDto,
  type InboxMessageDto,
  type InboxMessagesPageDto,
  type UnifiedConversationsPageDto,
  type UserDto,
} from '@avantcrm/contracts';
import { AuthGuard } from '../auth/auth.guard.js';
import { RequirePermission } from '../common/require-permission.decorator.js';
import { RequirePermissionGuard } from '../common/require-permission.guard.js';
import { CurrentUser } from '../auth/current-user.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { InboxService } from './inbox.service.js';

const chatsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  offset: z.coerce.number().int().min(0).max(10000).default(0),
  q: z.string().trim().max(128).optional(),
  connectionId: z.string().trim().min(1).optional(),
});

const messagesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(40),
  before: z.coerce.number().int().positive().optional(),
  beforeId: z.string().max(256).optional(),
});

const chatIdSchema = z.string().trim().min(1).max(160);
const MAX_MEDIA_BYTES = 15 * 1024 * 1024;


const MEDIA_MIME_BY_EXT: Record<string, string> = {
  ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', mp3: 'audio/mpeg', m4a: 'audio/mp4',
  wav: 'audio/wav', mp4: 'video/mp4', webm: 'video/webm', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  png: 'image/png', gif: 'image/gif', webp: 'image/webp', pdf: 'application/pdf',
};

function resolveMediaMime(mime: string, path: string): string {
  const normalized = (mime || '').split(';')[0]?.trim().toLowerCase() ?? '';
  if (normalized && normalized !== 'application/octet-stream' && normalized !== 'binary/octet-stream') {
    return mime;
  }
  const ext = path.split('?')[0]?.split('.').pop()?.toLowerCase() ?? '';
  return MEDIA_MIME_BY_EXT[ext] ?? mime;
}

@Controller('inbox')
@UseGuards(AuthGuard, RequirePermissionGuard)
export class InboxController {
  constructor(private readonly inbox: InboxService) {}

  @Get('connections')
  @RequirePermission('campaigns.view')
  listConnections(@CurrentUser() actor: UserDto): ChannelConnectionDto[] {
    return this.inbox.listConnections(actor);
  }
  @Get('conversations')
  @RequirePermission('campaigns.view')
  listAllConversations(
    @CurrentUser() actor: UserDto,
    @Query(new ZodValidationPipe(chatsQuerySchema)) query: z.infer<typeof chatsQuerySchema>,
  ): Promise<UnifiedConversationsPageDto> {
    return this.inbox.listAllConversations(actor, query);
  }

  @Get('connections/:connectionId/chats')
  @RequirePermission('campaigns.view')
  listChats(
    @CurrentUser() actor: UserDto,
    @Param('connectionId') connectionId: string,
    @Query(new ZodValidationPipe(chatsQuerySchema)) query: z.infer<typeof chatsQuerySchema>,
  ): Promise<InboxChatsPageDto> {
    return this.inbox.listChats(actor, connectionId, query);
  }

  @Get('connections/:connectionId/chats/:chatId/messages')
  @RequirePermission('campaigns.view')
  listMessages(
    @CurrentUser() actor: UserDto,
    @Param('connectionId') connectionId: string,
    @Param('chatId') chatId: string,
    @Query(new ZodValidationPipe(messagesQuerySchema)) query: z.infer<typeof messagesQuerySchema>,
  ): Promise<InboxMessagesPageDto> {
    const parsedChatId = chatIdSchema.safeParse(chatId);
    if (!parsedChatId.success) throw new BadRequestException({ statusCode: 400, message: 'chatId inválido' });
    return this.inbox.listMessages(actor, connectionId, parsedChatId.data, query);
  }

  @Post('connections/:connectionId/chats/:chatId/messages')
  @RequirePermission('campaigns.view')
  sendMessage(
    @CurrentUser() actor: UserDto,
    @Param('connectionId') connectionId: string,
    @Param('chatId') chatId: string,
    @Body(new ZodValidationPipe(sendInboxMessageSchema)) body: { text: string; replyToId?: string },
  ): Promise<InboxMessageDto> {
    const parsedChatId = chatIdSchema.safeParse(chatId);
    if (!parsedChatId.success) throw new BadRequestException({ statusCode: 400, message: 'chatId inválido' });
    return this.inbox.sendText(actor, connectionId, parsedChatId.data, body);
  }

  @Post('connections/:connectionId/chats/:chatId/media')
  @RequirePermission('campaigns.view')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_MEDIA_BYTES } }))
  async sendMedia(
    @CurrentUser() actor: UserDto,
    @Param('connectionId') connectionId: string,
    @Param('chatId') chatId: string,
    @UploadedFile() file: { buffer: Buffer; size: number; mimetype: string; originalname: string } | undefined,
    @Body() body: Record<string, unknown>,
  ): Promise<InboxMessageDto> {
    const parsedChatId = chatIdSchema.safeParse(chatId);
    if (!parsedChatId.success) throw new BadRequestException({ statusCode: 400, message: 'chatId inválido' });
    if (!file) throw new BadRequestException({ statusCode: 400, message: 'Arquivo não enviado' });
    if (file.size > MAX_MEDIA_BYTES) throw new BadRequestException({ statusCode: 400, message: 'Arquivo acima de 15 MB' });
    const caption = typeof body.caption === 'string' && body.caption.trim() ? body.caption.trim().slice(0, 4096) : undefined;
    const replyToId = typeof body.replyToId === 'string' && body.replyToId ? body.replyToId.slice(0, 256) : undefined;
    return this.inbox.sendMedia(actor, connectionId, parsedChatId.data, {
      fileName: file.originalname || 'arquivo',
      mime: file.mimetype || 'application/octet-stream',
      base64: file.buffer.toString('base64'),
      caption,
      replyToId,
    });
  }

  @Post('connections/:connectionId/messages/:messageId/edit')
  @RequirePermission('campaigns.view')
  editMessage(
    @CurrentUser() actor: UserDto,
    @Param('connectionId') connectionId: string,
    @Param('messageId') messageId: string,
    @Body(new ZodValidationPipe(editInboxMessageSchema)) body: { text: string },
  ): Promise<InboxMessageDto> {
    return this.inbox.editMessage(actor, connectionId, messageId, body.text);
  }

  @Post('connections/:connectionId/messages/:messageId/delete')
  @RequirePermission('campaigns.view')
  deleteMessage(
    @CurrentUser() actor: UserDto,
    @Param('connectionId') connectionId: string,
    @Param('messageId') messageId: string,
  ): Promise<InboxMessageDto> {
    return this.inbox.deleteMessage(actor, connectionId, messageId);
  }

  @Get('unread')
  @RequirePermission('campaigns.view')
  unreadSummary(@CurrentUser() actor: UserDto): Promise<{ unread: number; chats: number }> {
    return this.inbox.unreadSummary(actor);
  }

  @Post('connections/:connectionId/chats/:chatId/read')
  @RequirePermission('campaigns.view')
  markRead(
    @CurrentUser() actor: UserDto,
    @Param('connectionId') connectionId: string,
    @Param('chatId') chatId: string,
    @Body(new ZodValidationPipe(inboxReadSchema)) body: { ids: string[] },
  ): Promise<{ ok: true }> {
    const parsedChatId = chatIdSchema.safeParse(chatId);
    if (!parsedChatId.success) throw new BadRequestException({ statusCode: 400, message: 'chatId inválido' });
    return this.inbox.markRead(actor, connectionId, parsedChatId.data, body.ids);
  }

  @Get('connections/:connectionId/sync')
  @RequirePermission('campaigns.view')
  getSyncState(
    @CurrentUser() actor: UserDto,
    @Param('connectionId') connectionId: string,
  ): Promise<{ sync: unknown }> {
    return this.inbox.getSyncState(actor, connectionId).then((sync) => ({ sync }));
  }

  @Get('connections/:connectionId/chats/:chatId/picture')
  @RequirePermission('campaigns.view')
  getChatPicture(
    @CurrentUser() actor: UserDto,
    @Param('connectionId') connectionId: string,
    @Param('chatId') chatId: string,
  ): Promise<{ avatarUrl: string | null }> {
    const parsedChatId = chatIdSchema.safeParse(chatId);
    if (!parsedChatId.success) throw new BadRequestException({ statusCode: 400, message: 'chatId inválido' });
    return this.inbox.fetchContactPicture(actor, connectionId, parsedChatId.data);
  }

  @Get('connections/:connectionId/groups')
  @RequirePermission('campaigns.view')
  listGroups(
    @CurrentUser() actor: UserDto,
    @Param('connectionId') connectionId: string,
  ): Promise<InboxGroupDto[]> {
    return this.inbox.listGroups(actor, connectionId);
  }

  @Get('connections/:connectionId/media')
  @RequirePermission('campaigns.view')
  async media(
    @CurrentUser() actor: UserDto,
    @Param('connectionId') connectionId: string,
    @Query('path') path: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const { buffer, mime } = await this.inbox.fetchMedia(actor, connectionId, path ?? '');
    response.setHeader('Content-Type', resolveMediaMime(mime, path ?? ''));
    response.setHeader('Content-Length', String(buffer.byteLength));
    response.setHeader('Cache-Control', 'private, max-age=86400, immutable');
    return new StreamableFile(buffer);
  }
}
