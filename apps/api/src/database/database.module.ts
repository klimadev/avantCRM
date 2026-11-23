import { Global, Module } from '@nestjs/common';
import { createDatabase, DATABASE } from './database.js';

@Global()
@Module({
  providers: [{ provide: DATABASE, useFactory: () => createDatabase() }],
  exports: [DATABASE],
})
export class DatabaseModule {}
