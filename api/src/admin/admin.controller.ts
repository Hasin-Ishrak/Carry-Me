import { Controller, Get } from '@nestjs/common';

import { Roles } from '../common/decorators/roles.decorator';
import { QueuesService } from '../queues/queues.service';

@Controller('admin')
export class AdminController {
  constructor(private readonly queues: QueuesService) {}

  @Get('intake/failed')
  @Roles('ADMIN')
  failedIntake() {
    return this.queues.getFailedIntakeJobs();
  }
}
