import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { createContactSchema, touchChannels, updateContactSchema, type ContactDto, type ContactProfileDto, type ContactWorkspaceDto, type CreateContactInput, type UpdateContactInput, type UserDto } from '@avantcrm/contracts';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.js';
import { OriginGuard } from '../common/origin.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { ContactsService } from './contacts.service.js';

@Controller('contacts')
@UseGuards(AuthGuard)
export class ContactsController {
  constructor(private readonly contacts: ContactsService) {}

  @Get()
  async list(@CurrentUser() actor: UserDto): Promise<ContactDto[]> {
    return this.contacts.list(actor);
  }

  @Post()
  @UseGuards(OriginGuard)
  async create(
    @CurrentUser() actor: UserDto,
    @Body(new ZodValidationPipe(createContactSchema)) input: CreateContactInput,
  ): Promise<ContactDto> {
    return this.contacts.create(actor, input);
  }

  @Patch(':id')
  @UseGuards(OriginGuard)
  async update(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateContactSchema)) input: UpdateContactInput,
  ): Promise<ContactDto> {
    return this.contacts.update(actor, id, input);
  }

  @Delete(':id')
  @UseGuards(OriginGuard)
  @HttpCode(204)
  async remove(@CurrentUser() actor: UserDto, @Param('id') id: string): Promise<void> {
    await this.contacts.remove(actor, id);
  }

  @Get(':id')
  async profile(@CurrentUser() actor: UserDto, @Param('id') id: string): Promise<ContactProfileDto> {
    return this.contacts.profile(actor, id);
  }
  /** Workspace de lead: agrega perfil, campanhas, enriquecimento e sinais em um único GET. */
  @Get(':id/workspace')
  async workspace(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
  ): Promise<ContactWorkspaceDto> {
    return this.contacts.workspace(actor, id);
  }


  /** Registra um toque real do detalhe (WhatsApp/ligação/e-mail/nota/tarefa).
   *  Sem isto, ÚLTIMO e "Sem retorno há 7d" seriam mock — proibido. */
  @Post(':id/touches')
  @UseGuards(OriginGuard)
  async touch(
    @CurrentUser() actor: UserDto,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(z.object({ channel: z.enum(touchChannels), summary: z.string().trim().max(160).optional() }))) input: { channel: (typeof touchChannels)[number]; summary?: string },
  ): Promise<{ at: string; channel: string; summary: string }> {
    return this.contacts.recordTouch(actor, id, input.channel, input.summary ?? '');
  }
}
