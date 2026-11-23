import { Controller, Get, UseGuards } from '@nestjs/common';
import type { ContactDto, UserDto } from '@avantcrm/contracts';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.js';
import { ContactsService } from './contacts.service.js';

@Controller('contacts')
@UseGuards(AuthGuard)
export class ContactsController {
  constructor(private readonly contacts: ContactsService) {}

  @Get()
  list(@CurrentUser() actor: UserDto): ContactDto[] {
    return this.contacts.list(actor);
  }
}
