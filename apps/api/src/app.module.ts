import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { AiModule } from './ai/ai.module.js';
import { AuthModule } from './auth/auth.module.js';
import { BaseModule } from './base/base.module.js';
import { AuditInterceptor } from './common/audit.interceptor.js';
import { CommonModule } from './common/common.module.js';
import { OriginGuard } from './common/origin.guard.js';
import { CrmModule } from './crm/crm.module.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { DatabaseModule } from './database/database.module.js';
import { EquipeModule } from './equipe/equipe.module.js';
import { FinanceModule } from './finance/finance.module.js';
import { PlatformModule } from './platform/platform.module.js';
import { RegistrationModule } from './registration/registration.module.js';
import { ReleasesModule } from './releases/releases.module.js';
import { SearchModule } from './search/search.module.js';
import { TasksModule } from './tasks/tasks.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { InboxModule } from './inbox/inbox.module.js';
import { IntegrationsModule } from './integrations/integrations.module.js';
import { OnboardingModule } from './onboarding/onboarding.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DatabaseModule,
    CommonModule,
    AiModule,
    AuthModule,
    CrmModule,
    DashboardModule,
    EquipeModule,
    BaseModule,
    FinanceModule,
    PlatformModule,
    RegistrationModule,
    SearchModule,
    TasksModule,
    NotificationsModule,
    IntegrationsModule,
    InboxModule,
    OnboardingModule,
    ReleasesModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: OriginGuard },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
})
export class AppModule {}