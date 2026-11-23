import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CommonModule } from '../common/common.module.js';
import { NotificationsController } from './notifications.controller.js';

@Module({
  imports: [AuthModule, CommonModule],
  controllers: [NotificationsController],
})
export class NotificationsModule {}