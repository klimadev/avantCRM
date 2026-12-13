import { Controller, Get, UseGuards } from '@nestjs/common';
import type { OnboardingProgressDto, UserDto } from '@avantcrm/contracts';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.js';
import { OnboardingService } from './onboarding.service.js';

@Controller('onboarding')
@UseGuards(AuthGuard)
export class OnboardingController {
  constructor(private readonly onboarding: OnboardingService) {}

  @Get('progress')
  progress(@CurrentUser() actor: UserDto): OnboardingProgressDto {
    return this.onboarding.getProgress(actor);
  }
}
