import { Body, Controller, Get, Inject, Post, Query, Res } from '@nestjs/common';
import {
  acceptInviteRequestSchema,
  type AcceptInviteRequestInput,
  type AcceptInviteResultDto,
  type InviteValidationDto,
  validateInviteQuerySchema,
  type ValidateInviteQueryInput,
} from '@avantcrm/contracts';
import type { Response } from 'express';
import { AuthService } from '../auth/auth.service.js';
import { Public } from '../auth/public.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { RegistrationService } from './registration.service.js';

@Controller('invites')
export class InvitesController {
  constructor(
    @Inject(RegistrationService) private readonly registration: RegistrationService,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  @Public()
  @Get('validate')
  validate(
    @Query(new ZodValidationPipe(validateInviteQuerySchema)) query: ValidateInviteQueryInput,
  ): InviteValidationDto {
    return this.registration.validate(query.token);
  }

  @Public()
  @Post('accept')
  async accept(
    @Body(new ZodValidationPipe(acceptInviteRequestSchema)) input: AcceptInviteRequestInput,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AcceptInviteResultDto> {
    const accepted = await this.registration.accept(input.token, {
      password: input.password,
      ...(input.name === undefined ? {} : { name: input.name }),
    });
    const session = await this.auth.login({ email: accepted.email, password: input.password });
    response.cookie('avant_session', session.token, {
      httpOnly: true,
      sameSite: 'strict',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: session.maxAge,
    });
    return session;
  }
}
