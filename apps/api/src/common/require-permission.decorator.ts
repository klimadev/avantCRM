import { SetMetadata } from '@nestjs/common';
import type { Permission } from '@avantcrm/contracts';

export const RequirePermission = (permission: Permission) =>
  SetMetadata('require_permission', permission);
