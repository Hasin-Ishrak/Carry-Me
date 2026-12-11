import { Module } from '@nestjs/common';

import { ParcelsModule } from '../parcels/parcels.module';
import { IntakeWorker } from './intake.worker';
import { QueuesModule } from './queues.module';
import { ScheduleWorker } from './schedule.worker';

/** Worker-only module. The HTTP app never imports this. */
@Module({
  imports: [ParcelsModule, QueuesModule],
  providers: [IntakeWorker, ScheduleWorker],
})
export class QueueConsumersModule {}
