import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit.service.js';
import { NotificationService } from './notification.service.js';
import { QuotaService } from './quota.service.js';

@Global()
@Module({
  providers: [AuditService, NotificationService, QuotaService],
  exports: [AuditService, NotificationService, QuotaService],
})
export class CommonModule {}
