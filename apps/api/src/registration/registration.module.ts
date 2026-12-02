import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CommonModule } from '../common/common.module.js';
import { InvitesController } from './invites.controller.js';
import { RegistrationController } from './registration.controller.js';
import { RegistrationService } from './registration.service.js';

@Module({
  imports: [AuthModule, CommonModule],
  controllers: [RegistrationController, InvitesController],
  providers: [RegistrationService],
})
export class RegistrationModule {}
