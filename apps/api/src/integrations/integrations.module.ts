import { Module } from '@nestjs/common';
import { CnpjIntegrationController } from './cnpj-integration.controller.js';
import { CnpjIntegrationService } from './cnpj-integration.service.js';

@Module({
  controllers: [CnpjIntegrationController],
  providers: [CnpjIntegrationService],
})
export class IntegrationsModule {}
