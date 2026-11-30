import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  createInviteSchema,
  impersonateSchema,
  toggleSuperAdminSchema,
  updatePlatformTenantSchema,
  type CreateInviteInput,
  type InviteDto,
  type PlatformAuditPageDto,
  type PlatformFinanceDto,
  type PlatformImpersonationDto,
  type PlatformInvoiceDto,
  type PlatformTenantDto,
  type ToggleSuperAdminInput,
  type UpdatePlatformTenantInput,
  type UserDto,
} from '@avantcrm/contracts';
import type { Request } from 'express';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { PlatformService } from './platform.service.js';

@Controller('platform')
@UseGuards(AuthGuard)
export class PlatformController {
  constructor(private readonly platform: PlatformService) {}

  @Get('tenants')
  listTenants(@CurrentUser() actor: UserDto): PlatformTenantDto[] {
    return this.platform.listTenants(actor);
  }

  @Patch('tenants/:id')
  updateTenant(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updatePlatformTenantSchema)) input: UpdatePlatformTenantInput,
  ): PlatformTenantDto {
    return this.platform.updateTenant(actor, id, input);
  }

  @Get('finance')
  finance(@CurrentUser() actor: UserDto): PlatformFinanceDto {
    return this.platform.finance(actor);
  }

  @Get('invoices')
  listInvoices(@CurrentUser() actor: UserDto): PlatformInvoiceDto[] {
    return this.platform.listInvoices(actor);
  }

  @Get('audit')
  listAudit(
    @CurrentUser() actor: UserDto,
    @Query('page') page = '1',
    @Query('pageSize') pageSize = '25',
  ): PlatformAuditPageDto {
    return this.platform.listAudit(actor, Number(page), Number(pageSize));
  }

  @Post('invites')
  createInvite(
    @CurrentUser() actor: UserDto,
    @Body(new ZodValidationPipe(createInviteSchema)) input: CreateInviteInput,
  ): InviteDto {
    return this.platform.createCompanyInvite(actor, input);
  }

  @Get('invites')
  listInvites(@CurrentUser() actor: UserDto): InviteDto[] {
    return this.platform.listInvites(actor);
  }

  @Post('impersonate')
  impersonate(
    @CurrentUser() actor: UserDto,
    @Req() request: Request,
    @Body(new ZodValidationPipe(impersonateSchema)) input: { tenantId: string },
  ): PlatformImpersonationDto {
    return this.platform.impersonate(actor, this.sessionToken(request), input.tenantId);
  }

  @Delete('impersonate')
  stopImpersonation(@CurrentUser() actor: UserDto, @Req() request: Request): PlatformImpersonationDto {
    return this.platform.stopImpersonation(actor, this.sessionToken(request));
  }
  @Patch('users/:id/super-admin')
  toggleSuperAdmin(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(toggleSuperAdminSchema)) input: ToggleSuperAdminInput,
  ): UserDto {
    return this.platform.toggleSuperAdmin(actor, id, input.isSuperAdmin);
  }


  private sessionToken(request: Request): string | undefined {
    const cookies = request.cookies as Record<string, unknown> | undefined;
    return typeof cookies?.avant_session === 'string' ? cookies.avant_session : undefined;
  }
}
