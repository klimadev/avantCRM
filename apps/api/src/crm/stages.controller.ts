import { Body, Controller, Param, Patch, UseGuards } from '@nestjs/common';
import { updateStageSchema, type StageDto, type UpdateStageInput, type UserDto } from '@avantcrm/contracts';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.js';
import { OriginGuard } from '../common/origin.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { FunnelsService } from './funnels.service.js';

@Controller('stages')
@UseGuards(AuthGuard)
export class StagesController {
  constructor(private readonly funnels: FunnelsService) {}

  @Patch(':id')
  @UseGuards(OriginGuard)
  update(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateStageSchema)) input: UpdateStageInput,
  ): StageDto {
    return this.funnels.updateStage(actor, id, input);
  }
}
