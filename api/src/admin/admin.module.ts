import { Module } from '@nestjs/common';

import { QueuesModule } from '../queues/queues.module';
import { AdminController } from './admin.controller';

@Module({
  imports: [QueuesModule],
  controllers: [AdminController],
})
export class AdminModule {}
