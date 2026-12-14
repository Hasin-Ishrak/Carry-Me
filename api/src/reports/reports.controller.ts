import {
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';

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

  @Get('analytics')
  @Roles('MERCHANT', 'ADMIN')
  analytics(
    @CurrentUser() user: AuthUser,
    @Query('days') days?: string,
  ) {
    return this.reportsService.analytics(user, Number(days ?? 30));
  }

  @Get('rider-earnings')
  @Roles('RIDER')
  riderEarnings(@CurrentUser() user: AuthUser, @Query('days') days?: string) {
    return this.reportsService.riderEarnings(user, Number(days ?? 30));
  }

  @Get('export-quota')
  @Roles('MERCHANT', 'ADMIN')
  quota(@CurrentUser() user: AuthUser) {
    return this.reportsService.quota(user);
  }

  @Post('export-quota')
  @Roles('MERCHANT', 'ADMIN')
  reserve(@CurrentUser() user: AuthUser) {
    return this.reportsService.reserveExport(user);
  }

  @Delete('export-quota/:id')
  @Roles('MERCHANT', 'ADMIN')
  release(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.reportsService.releaseExport(user, id);
  }
}
