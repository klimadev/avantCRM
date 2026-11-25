import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import type { NotificationDto, UserDto } from '@avantcrm/contracts';
import { readNotificationsSchema } from '@avantcrm/contracts';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.js';
import { NotificationService } from '../common/notification.service.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';

@Controller('notifications')
@UseGuards(AuthGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationService) {}

  @Get()
  list(@CurrentUser() actor: UserDto): NotificationDto[] {
    return this.notifications.list(actor.tenantId, actor.id);
  }

  @Get('unread-count')
  unreadCount(@CurrentUser() actor: UserDto): { count: number } {
    return { count: this.notifications.unreadCount(actor.tenantId, actor.id) };
  }

  @Post('read')
  markRead(
    @CurrentUser() actor: UserDto,
    @Body(new ZodValidationPipe(readNotificationsSchema)) input: { ids: string[] },
  ): void {
    this.notifications.markRead(actor.tenantId, actor.id, input.ids);
  }
}