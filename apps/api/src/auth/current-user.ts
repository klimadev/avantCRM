import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { UserDto } from '@avantcrm/contracts';
import type { Request } from 'express';

export type AuthenticatedRequest = Request & { user: UserDto };

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): UserDto =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
