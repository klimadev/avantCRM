import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import {
  createFinanceEntrySchema,
  financeActionSchema,
  type CreateFinanceEntryInput,
  type FinanceActionResultDto,
  type FinanceActionInput,
  type FinanceEntryDto,
  type FinanceWorkspaceDto,
  type UserDto,
} from '@avantcrm/contracts';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.js';
import { OriginGuard } from '../common/origin.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { FinanceService } from './finance.service.js';

@Controller('finance')
@UseGuards(AuthGuard)
export class FinanceController {
  constructor(private readonly finance: FinanceService) {}

  @Get()
  getWorkspace(@CurrentUser() actor: UserDto): FinanceWorkspaceDto {
    return this.finance.getWorkspace(actor);
  }

  @Post()
  @UseGuards(OriginGuard)
  create(
    @CurrentUser() actor: UserDto,
    @Body(new ZodValidationPipe(createFinanceEntrySchema)) input: CreateFinanceEntryInput,
  ): FinanceEntryDto {
    return this.finance.create(actor, input);
  }

  @Post('actions')
  @UseGuards(OriginGuard)
  action(
    @CurrentUser() actor: UserDto,
    @Body(new ZodValidationPipe(financeActionSchema)) input: FinanceActionInput,
  ): FinanceActionResultDto {
    return this.finance.applyAction(actor, input);
  }
}
