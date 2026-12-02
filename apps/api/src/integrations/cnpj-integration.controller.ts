import { Controller, Get, Param } from '@nestjs/common';
import type { CnpjIntegrationDto } from '@avantcrm/contracts';
import { CnpjIntegrationService } from './cnpj-integration.service.js';

@Controller('integrations')
export class CnpjIntegrationController {
  constructor(private readonly cnpj: CnpjIntegrationService) {}

  @Get('cnpj/:cnpj')
  lookup(@Param('cnpj') value: string): Promise<CnpjIntegrationDto> {
    return this.cnpj.lookup(value);
  }
}
