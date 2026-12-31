import { type CanActivate, type ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import type { Request } from 'express';

@Injectable()
export class OriginGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return true;
    const origin = request.get('origin') ?? request.get('referer');
    if (!origin) return true;

    let originHost = origin;
    try {
      const parsed = new URL(origin);
      originHost = parsed.host;
    } catch {
      // not a full url, keep as is
    }

    const configured = [
      process.env.APP_ORIGIN,
      ...(process.env.CORS_ORIGIN?.split(',') ?? []),
      'http://127.0.0.1:58921',
      'http://localhost:58921'
    ]
      .filter((value): value is string => Boolean(value))
      .map((value) => {
        try {
          return new URL(value).host;
        } catch {
          return value.trim();
        }
      });
    const expected = request.get('host');
    if ([expected, originHost, ...configured].includes(originHost)) return true;
    throw new ForbiddenException({ statusCode: 403, message: `Origin não permitida (recebido: ${origin}, host esperado/configurado: ${expected} / ${configured.join(', ')})` });
  }
}
