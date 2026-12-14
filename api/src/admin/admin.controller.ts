import { Controller, Delete, Get } from '@nestjs/common';

import { Roles } from '../common/decorators/roles.decorator';
import { AdminNotificationsService } from '../redis/admin-notifications.service';
import { QueuesService } from '../queues/queues.service';

@Controller('admin')
export class AdminController {
  constructor(
    private readonly queues: QueuesService,
    private readonly notifications: AdminNotificationsService,
  ) {}

  @Get('intake/failed')
  @Roles('ADMIN')
  failedIntake() {
    return this.queues.getFailedIntakeJobs();
  }

  @Get('intake/queued')
  @Roles('ADMIN')
  queuedIntake() {
    return this.queues.getQueuedIntakeJobs();
  }

  @Get('rider-declines')
  @Roles('ADMIN')
  riderDeclines() {
    return this.notifications.listRiderDeclines();
  }

  @Delete('rider-declines')
  @Roles('ADMIN')
  clearRiderDeclines() {
    return this.notifications.clearRiderDeclines();
  }
}
