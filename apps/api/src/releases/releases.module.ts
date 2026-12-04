import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { MetaController, ReleasesController } from './releases.controller.js';
import { ReleasesService } from './releases.service.js';

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [ReleasesController, MetaController],
  providers: [ReleasesService],
  exports: [ReleasesService],
})
export class ReleasesModule {}