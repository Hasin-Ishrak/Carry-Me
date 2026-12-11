import { Module } from '@nestjs/common';

import { QueuesModule } from '../queues/queues.module';
import { ParcelStatusService } from './parcel-status.service';
import { ParcelsController } from './parcels.controller';
import { ParcelsService } from './parcels.service';

@Module({
  imports: [QueuesModule],
  controllers: [ParcelsController],
  providers: [ParcelsService, ParcelStatusService],
  exports: [ParcelStatusService],
})
export class ParcelsModule {}
