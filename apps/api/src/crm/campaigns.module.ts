import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CampaignsController, ChannelConnectionsController } from './campaigns.controller.js';
import { ConexoesController } from './conexoes.controller.js';
import { CampaignsService } from './campaigns.service.js';
import { CampaignsWorker } from './campaigns.worker.js';

@Module({
  imports: [AuthModule],
  controllers: [CampaignsController, ChannelConnectionsController, ConexoesController],
  providers: [CampaignsService, CampaignsWorker],
  exports: [CampaignsService],
})
export class CampaignsModule {}
