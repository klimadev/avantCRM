import { ForbiddenException } from '@nestjs/common';
import type { Permission, UserDto } from '@avantcrm/contracts';

export function requirePermission(actor: UserDto, permission: Permission): void {
  if (!actor.role.permissions.includes(permission)) {
    throw new ForbiddenException({
      statusCode: 403,
      message: `Permissão ${permission} necessária`,
      code: 'FORBIDDEN_SCOPE',
    });
  }
}

export function requireSuperAdmin(actor: UserDto): void {
  if (!actor.isSuperAdmin) {
    throw new ForbiddenException({
      statusCode: 403,
      message: 'Acesso restrito ao super admin da plataforma',
      code: 'FORBIDDEN_SCOPE',
    });
  }
}

export function assertSameTenant(actor: UserDto, tenantId: string): void {
  if (actor.tenantId !== tenantId) {
    throw new ForbiddenException({
      statusCode: 403,
      message: 'Registro pertence a outro tenant',
      code: 'FORBIDDEN_SCOPE',
    });
  }
}
