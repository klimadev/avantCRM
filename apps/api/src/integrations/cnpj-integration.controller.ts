import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import type { CnpjIntegrationDto } from '@avantcrm/contracts';
import { AuthGuard } from '../auth/auth.guard.js';
import { CnpjIntegrationService } from './cnpj-integration.service.js';

@Controller('integrations')
@UseGuards(AuthGuard)
export class CnpjIntegrationController {
  constructor(private readonly cnpj: CnpjIntegrationService) {}

  @Get('cnpj/:cnpj')
  lookup(@Param('cnpj') value: string): Promise<CnpjIntegrationDto> {
    return this.cnpj.lookup(value);
  }
}
