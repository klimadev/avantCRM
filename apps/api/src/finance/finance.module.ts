import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CommonModule } from '../common/common.module.js';
import { FinanceController } from './finance.controller.js';
import { FinanceService } from './finance.service.js';

@Module({
  imports: [AuthModule, CommonModule],
  controllers: [FinanceController],
  providers: [FinanceService],
})
export class FinanceModule {}
