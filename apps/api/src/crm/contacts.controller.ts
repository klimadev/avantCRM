import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { createContactSchema, type ContactDto, type ContactProfileDto, type CreateContactInput, type UserDto } from '@avantcrm/contracts';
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
  list(@CurrentUser() actor: UserDto): ContactDto[] {
    return this.contacts.list(actor);
  }

  @Post()
  @UseGuards(OriginGuard)
  create(
    @CurrentUser() actor: UserDto,
    @Body(new ZodValidationPipe(createContactSchema)) input: CreateContactInput,
  ): ContactDto {
    return this.contacts.create(actor, input);
  }

  @Get(':id')
  profile(@CurrentUser() actor: UserDto, @Param('id') id: string): ContactProfileDto {
    return this.contacts.profile(actor, id);
  }
}
