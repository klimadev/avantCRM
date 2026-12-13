import { z } from 'zod';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  channelConnectionBaseSchema,
  createChannelConnectionSchema,
  pairingCodeRequestSchema,
  type ChannelConnectionDto,
  type CreateChannelConnectionInput,
  type PairingCodeDto,
  type PairingQrDto,
  type PairingStatusDto,
  type UserDto,
} from '@avantcrm/contracts';
import { AuthGuard } from '../auth/auth.guard.js';
import { RequirePermission } from '../common/require-permission.decorator.js';
import { RequirePermissionGuard } from '../common/require-permission.guard.js';
import { CurrentUser } from '../auth/current-user.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { CampaignsService } from './campaigns.service.js';

const updateConnectionSchema = channelConnectionBaseSchema
  .pick({ name: true, instance: true })
  .extend({ color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional() })
  .partial();

@Controller('conexoes')
@UseGuards(AuthGuard, RequirePermissionGuard)
export class ConexoesController {
  constructor(private readonly campaigns: CampaignsService) {}

  @Get()
  @RequirePermission('campaigns.view')
  list(@CurrentUser() actor: UserDto): Promise<ChannelConnectionDto[]> {
    return this.campaigns.listConnections(actor);
  }

  @Post()
  @RequirePermission('campaigns.manage')
  create(
    @CurrentUser() actor: UserDto,
    @Body(new ZodValidationPipe(createChannelConnectionSchema)) input: CreateChannelConnectionInput,
  ): Promise<ChannelConnectionDto> {
    return this.campaigns.createConnection(actor, input);
  }

  @Get(':id')
  @RequirePermission('campaigns.view')
  async get(@CurrentUser() actor: UserDto, @Param('id') id: string): Promise<ChannelConnectionDto> {
    return this.campaigns.getConnection(actor, id);
  }

  @Patch(':id')
  @RequirePermission('campaigns.manage')
  async update(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateConnectionSchema)) input: { name?: string; instance?: string; color?: string },
  ): Promise<ChannelConnectionDto> {
    return this.campaigns.updateConnection(actor, id, input);
  }

  @Delete(':id')
  @RequirePermission('campaigns.manage')
  async remove(@CurrentUser() actor: UserDto, @Param('id') id: string): Promise<void> {
    await this.campaigns.deleteConnection(actor, id);
  }

  @Post(':id/restore')
  @RequirePermission('campaigns.manage')
  async restore(@CurrentUser() actor: UserDto, @Param('id') id: string): Promise<ChannelConnectionDto> {
    return this.campaigns.restoreConnection(actor, id);
  }

  @Post(':id/sincronizar-telefone')
  @RequirePermission('campaigns.manage')
  async syncPhone(@CurrentUser() actor: UserDto, @Param('id') id: string): Promise<{ phone: string; status: string }> {
    return this.campaigns.syncPhone(actor, id);
  }

  // Pareamento: QR/pairing/status normalizados; a api key nunca sai do servidor.
  @Post(':id/qr')
  @RequirePermission('campaigns.manage')
  async pairingQr(@CurrentUser() actor: UserDto, @Param('id') id: string): Promise<PairingQrDto> {
    return this.campaigns.getPairingQr(actor, id);
  }

  @Get(':id/status')
  @RequirePermission('campaigns.view')
  async pairingStatus(@CurrentUser() actor: UserDto, @Param('id') id: string): Promise<PairingStatusDto> {
    return this.campaigns.getPairingStatus(actor, id);
  }

  @Post(':id/pairing-code')
  @RequirePermission('campaigns.manage')
  async pairingCode(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(pairingCodeRequestSchema)) input: { phone: string },
  ): Promise<PairingCodeDto> {
    return this.campaigns.getPairingCode(actor, id, input.phone);
  }
}