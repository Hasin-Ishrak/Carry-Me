import { Module } from '@nestjs/common';

import { RateLimitGuard } from '../common/guards/rate-limit.guard';
import { TrackController } from './track.controller';
import { TrackService } from './track.service';

@Module({
  controllers: [TrackController],
  providers: [TrackService, RateLimitGuard],
})
export class TrackModule {}
