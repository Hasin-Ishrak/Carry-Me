import { Module } from '@nestjs/common';

import { AttachmentsModule } from '../attachments/attachments.module';
import { ParcelsModule } from '../parcels/parcels.module';
import { AttachmentWorker } from './attachment.worker';
import { IntakeWorker } from './intake.worker';
import { QueuesModule } from './queues.module';
import { ScheduleWorker } from './schedule.worker';

/** Worker-only module. The HTTP app never imports this. */
@Module({
  imports: [ParcelsModule, QueuesModule, AttachmentsModule],
  providers: [IntakeWorker, ScheduleWorker, AttachmentWorker],
})
export class QueueConsumersModule {}
