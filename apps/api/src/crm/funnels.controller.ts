import { Controller, Get, UseGuards } from '@nestjs/common';
import type { FunnelDto, UserDto } from '@avantcrm/contracts';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.js';
import { FunnelsService } from './funnels.service.js';

@Controller('funnels')
@UseGuards(AuthGuard)
export class FunnelsController {
  constructor(private readonly funnels: FunnelsService) {}

  @Get()
  list(@CurrentUser() actor: UserDto): FunnelDto[] {
    return this.funnels.list(actor);
  }
}
