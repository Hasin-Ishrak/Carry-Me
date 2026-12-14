import { Module } from '@nestjs/common';

import { AttachmentsModule } from '../attachments/attachments.module';
import { QueuesModule } from '../queues/queues.module';
import { ParcelStatusService } from './parcel-status.service';
import { ParcelsController } from './parcels.controller';
import { ParcelsService } from './parcels.service';

@Module({
  imports: [QueuesModule, AttachmentsModule],
  controllers: [ParcelsController],
  providers: [ParcelsService, ParcelStatusService],
  exports: [ParcelStatusService],
})
export class ParcelsModule {}
