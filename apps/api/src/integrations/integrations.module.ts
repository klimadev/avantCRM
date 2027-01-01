import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CnpjIntegrationController } from './cnpj-integration.controller.js';
import { CnpjIntegrationService } from './cnpj-integration.service.js';

@Module({
  imports: [AuthModule],
  controllers: [CnpjIntegrationController],
  providers: [CnpjIntegrationService],
})
export class IntegrationsModule {}
