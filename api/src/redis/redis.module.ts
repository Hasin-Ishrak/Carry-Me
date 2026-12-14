import { Global, Module } from '@nestjs/common';

import { AdminNotificationsService } from './admin-notifications.service';
import { RedisService } from './redis.service';

@Global()
@Module({
  providers: [RedisService, AdminNotificationsService],
  exports: [RedisService, AdminNotificationsService],
})
export class RedisModule {}
