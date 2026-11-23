import { type CanActivate, type ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import type { Request } from 'express';

@Injectable()
export class OriginGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return true;
    const origin = request.get('origin');
    if (!origin) return true;

    const configured = [process.env.APP_ORIGIN, ...(process.env.CORS_ORIGIN?.split(',') ?? [])]
      .filter((value): value is string => Boolean(value))
      .map((value) => value.trim());
    const expected = `${request.protocol}://${request.get('host')}`;
    if ([expected, ...configured].includes(origin)) return true;
    throw new ForbiddenException({ statusCode: 403, message: 'Origin não permitida' });
  }
}
