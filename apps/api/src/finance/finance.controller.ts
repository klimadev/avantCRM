import { Controller, Get, UseGuards } from '@nestjs/common';
import type { FinanceSummaryDto, UserDto } from '@avantcrm/contracts';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.js';
import { FinanceService } from './finance.service.js';

@Controller('finance')
@UseGuards(AuthGuard)
export class FinanceController {
  constructor(private readonly finance: FinanceService) {}

  @Get('summary')
  summary(@CurrentUser() actor: UserDto): FinanceSummaryDto {
    return this.finance.summary(actor);
  }
}
