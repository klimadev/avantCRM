import { Body, Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import { loginSchema, setupSchema, type LoginInput, type SetupInput, type UserDto } from '@avantcrm/contracts';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { AuthService } from './auth.service.js';
import { CurrentUser } from './current-user.js';
import { Public } from './public.js';

const loginRateLimit = Number(process.env.AUTH_LOGIN_RATE_LIMIT ?? 5);

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: loginRateLimit, ttl: 60_000 } })
  @Post('login')
  async login(
    @Body(new ZodValidationPipe(loginSchema)) input: LoginInput,
    @Res({ passthrough: true }) response: Response,
  ): Promise<UserDto> {
    const result = await this.auth.login(input);
    response.cookie('avant_session', result.token, this.cookieOptions(result.maxAge));
    return result.user;
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: loginRateLimit, ttl: 60_000 } })
  @Get('setup')
  async needsSetup(): Promise<{ needsSetup: boolean }> {
    return this.auth.needsSetup();
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: loginRateLimit, ttl: 60_000 } })
  @Post('setup')
  async setup(
    @Body(new ZodValidationPipe(setupSchema)) input: SetupInput,
    @Res({ passthrough: true }) response: Response,
  ): Promise<UserDto> {
    const result = await this.auth.setup(input);
    response.cookie('avant_session', result.token, this.cookieOptions(result.maxAge));
    return result.user;
  }

  @Get('me')
  me(@CurrentUser() user: UserDto): UserDto {
    return user;
  }

  @Post('logout')
  logout(@Req() request: Request, @Res({ passthrough: true }) response: Response): { ok: true } {
    const cookies = request.cookies as Record<string, unknown> | undefined;
    this.auth.logout(typeof cookies?.avant_session === 'string' ? cookies.avant_session : undefined);
    response.clearCookie('avant_session', this.cookieOptions());
    return { ok: true };
  }

  private cookieOptions(maxAge?: number) {
    return {
      httpOnly: true,
      sameSite: 'strict' as const,
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      ...(maxAge === undefined ? {} : { maxAge }),
    };
  }
}
