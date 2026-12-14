import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';

import type { AuthUser } from '../common/domain';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import {
  AssignParcelDto,
  BulkParcelsDto,
  ChangeParcelStatusDto,
  UpdateReceiverDto,
} from './dto/parcels.dto';
import { ParcelsService } from './parcels.service';

@Controller('parcels')
export class ParcelsController {
  constructor(private readonly parcelsService: ParcelsService) {}

  @Post('bulk')
  @Roles('MERCHANT')
  createBulk(@CurrentUser() user: AuthUser, @Body() dto: BulkParcelsDto) {
    return this.parcelsService.createBulk(user, dto.parcels);
  }

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.parcelsService.list(user);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.parcelsService.findOne(user, id);
  }

  @Get(':id/events')
  events(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.parcelsService.events(user, id);
  }

  @Patch(':id')
  @Roles('MERCHANT')
  updateReceiver(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateReceiverDto,
  ) {
    return this.parcelsService.updateReceiver(user, id, dto);
  }

  @Post(':id/approve')
  @Roles('ADMIN')
  approve(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.parcelsService.approve(user, id);
  }

  @Post(':id/cancel')
  @Roles('MERCHANT')
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.parcelsService.cancel(user, id);
  }

  @Post(':id/assign')
  @Roles('ADMIN')
  assign(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: AssignParcelDto,
  ) {
    return this.parcelsService.assign(user, id, dto.riderId);
  }

  @Post(':id/status')
  @Roles('RIDER')
  changeStatus(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ChangeParcelStatusDto,
  ) {
    return this.parcelsService.changeStatus(
      user,
      id,
      dto.status,
      dto.note,
      dto.reasonCode,
    );
  }
}
