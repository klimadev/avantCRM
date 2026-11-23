import { Controller, Get, UseGuards } from '@nestjs/common';
import type { DashboardDto, UserDto } from '@avantcrm/contracts';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.js';
import { DashboardService } from './dashboard.service.js';

@Controller('dashboard')
@UseGuards(AuthGuard)
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  getDashboard(@CurrentUser() actor: UserDto): DashboardDto {
    return this.dashboard.getDashboard(actor);
  }
}
