import { Controller, Get, Post, Param, UseGuards } from '@nestjs/common';
import type { ReleaseFeedDto, ReleaseReadDto, AppMetaDto } from '@avantcrm/contracts';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.js';
import { ReleasesService } from './releases.service.js';

@Controller('releases')
@UseGuards(AuthGuard)
export class ReleasesController {
  constructor(private readonly releases: ReleasesService) {}

  @Get()
  async getFeed(@CurrentUser() actor: { tenantId: string; id: string }): Promise<ReleaseFeedDto> {
    return this.releases.getFeed(actor.tenantId, actor.id);
  }

  @Post(':version/read')
  async markRead(
    @CurrentUser() actor: { tenantId: string; id: string },
    @Param('version') version: string,
  ): Promise<ReleaseReadDto> {
    return this.releases.markRead(actor.tenantId, actor.id, version);
  }
}

@Controller('meta')
@UseGuards(AuthGuard)
export class MetaController {
  constructor(private readonly releases: ReleasesService) {}

  @Get()
  getMeta(): AppMetaDto {
    return this.releases.getMeta();
  }
}