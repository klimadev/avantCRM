import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { CommonModule } from '../common/common.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { CrmModule } from '../crm/crm.module.js';
import { InboxModule } from '../inbox/inbox.module.js';
import { TasksModule } from '../tasks/tasks.module.js';
import { AiAgentsService } from './ai-agents.service.js';
import { AiGovernanceService } from './ai-governance.service.js';
import { AiCopilotService } from './ai-copilot.service.js';
import { AiChatsService } from './ai-chats.service.js';
import { AiController } from './ai.controller.js';
import { AiRunnerService } from './ai-runner.service.js';
import { AiSimulationService } from './ai-simulation.service.js';
import { AiToolsService } from './ai-tools.service.js';
import { AiWorker } from './ai.worker.js';
import { BaileygateWebhookService } from './baileygate-webhook.service.js';

@Module({
  imports: [AuthModule, DatabaseModule, CrmModule, InboxModule, TasksModule, CommonModule],
  providers: [
    AiAgentsService,
    AiGovernanceService,
    AiChatsService,
    AiCopilotService,
    AiRunnerService,
    AiSimulationService,
    AiToolsService,
    AiWorker,
    BaileygateWebhookService,
  ],
  controllers: [AiController],
  exports: [AiAgentsService, AiGovernanceService, AiRunnerService],
})
export class AiModule {}
