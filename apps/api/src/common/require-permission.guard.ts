import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { requirePermission } from './authorization.js';
import type { Permission, UserDto } from '@avantcrm/contracts';

@Injectable()
export class RequirePermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const permission = this.reflector.getAllAndOverride<Permission>('require_permission', [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!permission) return true;

    const actor = context.switchToHttp().getRequest<Request & { user?: UserDto }>().user;
    if (!actor) return false;

    requirePermission(actor, permission);
    return true;
  }
}
