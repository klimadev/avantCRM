import { Body, Controller, Get, Inject, Param, Post } from '@nestjs/common';
import {
  acceptInviteSchema,
  type AcceptInviteInput,
  type InvitePreviewDto,
  type RegistrationResultDto,
} from '@avantcrm/contracts';
import { Public } from '../auth/public.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { RegistrationService } from './registration.service.js';

@Controller('registration')
export class RegistrationController {
  constructor(@Inject(RegistrationService) private readonly registration: RegistrationService) {}

  @Public()
  @Get(':token')
  preview(@Param('token') token: string): InvitePreviewDto {
    return this.registration.preview(token);
  }

  @Public()
  @Post(':token')
  accept(
    @Param('token') token: string,
    @Body(new ZodValidationPipe(acceptInviteSchema)) input: AcceptInviteInput,
  ): Promise<RegistrationResultDto> {
    return this.registration.accept(token, input as Omit<AcceptInviteInput, 'name'> & { name?: string; email?: string });
  }
}
