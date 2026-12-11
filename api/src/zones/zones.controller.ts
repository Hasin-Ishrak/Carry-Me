import { Body, Controller, Get, Post } from '@nestjs/common';

import { Roles } from '../common/decorators/roles.decorator';
import { CreateZoneDto } from './dto/create-zone.dto';
import { ZonesService } from './zones.service';

@Controller('zones')
export class ZonesController {
  constructor(private readonly zonesService: ZonesService) {}

  @Get()
  findAll() {
    return this.zonesService.findAll();
  }

  @Post()
  @Roles('ADMIN')
  create(@Body() dto: CreateZoneDto) {
    return this.zonesService.create(dto.name);
  }
}
