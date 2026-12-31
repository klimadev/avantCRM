import { Module } from '@nestjs/common';
import { CommonModule } from '../common/common.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { CampaignsModule } from './campaigns.module.js';
import { ChecklistCatalogController } from './checklist-catalog.controller.js';
import { ContactsController } from './contacts.controller.js';
import { ContactsService } from './contacts.service.js';
import { DealsController } from './deals.controller.js';
import { DealsService } from './deals.service.js';
import { FunnelsController } from './funnels.controller.js';
import { FunnelsService } from './funnels.service.js';
import { StagesController } from './stages.controller.js';

@Module({
  imports: [AuthModule, CampaignsModule, CommonModule],
  controllers: [
    ChecklistCatalogController,
    ContactsController,
    DealsController,
    FunnelsController,
    StagesController,
  ],
  providers: [ContactsService, FunnelsService, DealsService],
  exports: [ContactsService, FunnelsService, DealsService],
})
export class CrmModule {}
