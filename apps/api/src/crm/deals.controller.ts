import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import {
  addDealNoteSchema,
  addDealProductSchema,
  checklistSchema,
  createDealSchema,
  moveDealSchema,
  outcomeSchema,
  type CreateDealInput,
  type DealDto,
  type MoveDealInput,
  type UserDto,
} from '@avantcrm/contracts';
import type { z } from 'zod';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.js';
import { OriginGuard } from '../common/origin.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DealsService } from './deals.service.js';

@Controller('deals')
@UseGuards(AuthGuard)
export class DealsController {
  constructor(private readonly deals: DealsService) {}

  @Get()
  list(@CurrentUser() actor: UserDto): DealDto[] {
    return this.deals.list(actor);
  }

  @Post()
  @UseGuards(OriginGuard)
  create(
    @CurrentUser() actor: UserDto,
    @Body(new ZodValidationPipe(createDealSchema)) input: CreateDealInput,
  ): DealDto {
    return this.deals.create(actor, input);
  }

  @Patch(':id/stage')
  @UseGuards(OriginGuard)
  move(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(moveDealSchema)) input: MoveDealInput,
  ): DealDto {
    return this.deals.move(actor, id, input);
  }

  @Patch(':id/checklist/:key')
  @UseGuards(OriginGuard)
  updateChecklist(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Param('key') key: string,
    @Body(new ZodValidationPipe(checklistSchema)) input: z.infer<typeof checklistSchema>,
  ): DealDto {
    return this.deals.updateChecklist(actor, id, key, input.done);
  }

  @Post(':id/notes')
  @UseGuards(OriginGuard)
  addNote(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(addDealNoteSchema)) input: z.infer<typeof addDealNoteSchema>,
  ): DealDto {
    return this.deals.addNote(actor, id, input.text);
  }

  @Post(':id/products')
  @UseGuards(OriginGuard)
  addProduct(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(addDealProductSchema)) input: z.infer<typeof addDealProductSchema>,
  ): DealDto {
    return this.deals.addProduct(actor, id, input);
  }

  @Post(':id/outcome')
  @UseGuards(OriginGuard)
  outcome(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(outcomeSchema)) input: z.infer<typeof outcomeSchema>,
  ): DealDto {
    return this.deals.outcome(actor, id, input);
  }
}
