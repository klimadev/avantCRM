import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { BaseController } from './base.controller.js';
import { BaseService } from './base.service.js';

@Module({
  imports: [AuthModule],
  controllers: [BaseController],
  providers: [BaseService],
  exports: [BaseService],
})
export class BaseModule {}
