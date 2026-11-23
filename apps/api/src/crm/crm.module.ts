import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ContactsController } from './contacts.controller.js';
import { ContactsService } from './contacts.service.js';
import { DealsController } from './deals.controller.js';
import { DealsService } from './deals.service.js';
import { FunnelsController } from './funnels.controller.js';
import { FunnelsService } from './funnels.service.js';

@Module({
  imports: [AuthModule],
  controllers: [ContactsController, FunnelsController, DealsController],
  providers: [ContactsService, FunnelsService, DealsService],
  exports: [ContactsService, FunnelsService, DealsService],
})
export class CrmModule {}
