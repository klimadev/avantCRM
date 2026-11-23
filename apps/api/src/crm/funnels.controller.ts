import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import {
  createFunnelSchema,
  createStageSchema,
  type CreateFunnelInput,
  type CreateStageInput,
  type FunnelConfigDto,
  type FunnelDto,
  type StageDto,
  type UserDto,
} from '@avantcrm/contracts';
import { z } from 'zod';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.js';
import { OriginGuard } from '../common/origin.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { FunnelsService } from './funnels.service.js';

const updateFunnelSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  dot: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
}).refine((input) => input.name !== undefined || input.dot !== undefined, 'Informe ao menos um campo');

@Controller('funnels')
@UseGuards(AuthGuard)
export class FunnelsController {
  constructor(private readonly funnels: FunnelsService) {}

  @Get()
  list(@CurrentUser() actor: UserDto): FunnelDto[] {
    return this.funnels.list(actor);
  }

  @Get('config')
  config(@CurrentUser() actor: UserDto): FunnelConfigDto[] {
    return this.funnels.config(actor);
  }

  @Post()
  @UseGuards(OriginGuard)
  create(
    @CurrentUser() actor: UserDto,
    @Body(new ZodValidationPipe(createFunnelSchema)) input: CreateFunnelInput,
  ): FunnelDto {
    return this.funnels.create(actor, input);
  }

  @Patch(':id')
  @UseGuards(OriginGuard)
  update(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateFunnelSchema)) input: z.infer<typeof updateFunnelSchema>,
  ): FunnelDto {
    return this.funnels.update(actor, id, input);
  }

  @Post(':id/stages')
  @UseGuards(OriginGuard)
  createStage(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(createStageSchema)) input: CreateStageInput,
  ): StageDto {
    return this.funnels.createStage(actor, id, input);
  }
}
