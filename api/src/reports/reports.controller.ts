import { Controller, Get } from '@nestjs/common';

import type { AuthUser } from '../common/domain';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { ReportsService } from './reports.service';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('daily')
  @Roles('MERCHANT', 'ADMIN')
  daily(@CurrentUser() user: AuthUser) {
    return this.reportsService.list(user);
  }
}
