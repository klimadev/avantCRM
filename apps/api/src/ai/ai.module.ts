import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CrmModule } from '../crm/crm.module.js';
import { InboxModule } from '../inbox/inbox.module.js';
import { TasksModule } from '../tasks/tasks.module.js';
import { AiAgentsService } from './ai-agents.service.js';
import { AiCopilotService } from './ai-copilot.service.js';
import { AiChatsService } from './ai-chats.service.js';
import { AiController } from './ai.controller.js';
import { AiRunnerService } from './ai-runner.service.js';
import { AiToolsService } from './ai-tools.service.js';
import { AiWorker } from './ai.worker.js';
import { BaileygateWebhookService } from './baileygate-webhook.service.js';

@Module({
  imports: [AuthModule, CrmModule, InboxModule, TasksModule],
  controllers: [AiController],
  providers: [
    AiAgentsService,
    AiChatsService,
    AiCopilotService,
    AiRunnerService,
    AiToolsService,
    AiWorker,
    BaileygateWebhookService,
  ],
  exports: [AiAgentsService],
})
export class AiModule {}
