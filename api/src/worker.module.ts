import { Module } from '@nestjs/common';

import { CloudinaryModule } from './cloudinary/cloudinary.module';
import { CronModule } from './cron/cron.module';
import { ParcelsModule } from './parcels/parcels.module';
import { QueueConsumersModule } from './queues/queue-consumers.module';
import { RedisModule } from './redis/redis.module';

/** Worker entrypoint: queues + cron only, no HTTP controllers or schedule in AppModule. */
@Module({
  imports: [
    RedisModule,
    CloudinaryModule,
    ParcelsModule,
    QueueConsumersModule,
    CronModule,
  ],
})
export class WorkerModule {}
