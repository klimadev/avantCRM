import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { EquipeController } from './equipe.controller.js';
import { EquipeService } from './equipe.service.js';

@Module({
  imports: [AuthModule],
  controllers: [EquipeController],
  providers: [EquipeService],
  exports: [EquipeService],
})
export class EquipeModule {}
