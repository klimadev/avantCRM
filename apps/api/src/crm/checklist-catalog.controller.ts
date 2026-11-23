import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import {
  createChecklistKeySchema,
  type ChecklistCatalogDto,
  type UserDto,
} from '@avantcrm/contracts';
import type { z } from 'zod';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.js';
import { OriginGuard } from '../common/origin.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { FunnelsService } from './funnels.service.js';

@Controller('checklist-catalog')
@UseGuards(AuthGuard)
export class ChecklistCatalogController {
  constructor(private readonly funnels: FunnelsService) {}

  @Get()
  list(@CurrentUser() actor: UserDto): ChecklistCatalogDto[] {
    return this.funnels.listCatalog(actor);
  }

  @Post()
  @UseGuards(OriginGuard)
  create(
    @CurrentUser() actor: UserDto,
    @Body(new ZodValidationPipe(createChecklistKeySchema)) input: z.infer<typeof createChecklistKeySchema>,
  ): ChecklistCatalogDto {
    return this.funnels.createCatalogKey(actor, input);
  }
}
