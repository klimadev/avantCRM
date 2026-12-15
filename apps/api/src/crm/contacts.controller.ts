import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { createContactSchema, updateContactSchema, type ContactDto, type ContactProfileDto, type CreateContactInput, type UpdateContactInput, type UserDto } from '@avantcrm/contracts';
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
}
