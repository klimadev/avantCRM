import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import type { CommandSearchDto, UserDto } from '@avantcrm/contracts';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.js';
import { SearchService } from './search.service.js';

@Controller('search')
@UseGuards(AuthGuard)
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get()
  command(
    @CurrentUser() actor: UserDto,
    @Query('query') query = '',
  ): CommandSearchDto {
    return { results: this.search.command(actor, query) };
  }
}