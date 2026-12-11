import { Controller, Get, Param, UseGuards } from '@nestjs/common';

import { Public } from '../common/decorators/public.decorator';
import { RateLimitGuard } from '../common/guards/rate-limit.guard';
import { TrackService } from './track.service';

@Controller('track')
export class TrackController {
  constructor(private readonly trackService: TrackService) {}

  @Public()
  @UseGuards(RateLimitGuard)
  @Get(':trackingNo')
  track(@Param('trackingNo') trackingNo: string) {
    return this.trackService.track(trackingNo);
  }
}
