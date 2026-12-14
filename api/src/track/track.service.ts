import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';

import type { FailureReason, ParcelStatus } from '../common/domain';
import { logEvent, logWarnEvent, reasonOf } from '../common/log';
import { db } from '../db/client';
import { parcelEvents, parcels } from '../db/schema';
import { RedisService } from '../redis/redis.service';

interface TrackEvent {
  status: ParcelStatus;
  note: string | null;
  reasonCode: FailureReason | null;
  createdAt: Date;
}

@Injectable()
export class TrackService {
  private readonly logger = new Logger(TrackService.name);

  constructor(private readonly redis: RedisService) {}

  async track(trackingNo: string) {
    const cacheKey = `track:${trackingNo}`;

    // CONCEPT: Redis - 60 second public tracking cache applied after rate limiting.
    try {
      const cached = await this.redis.client.get(cacheKey);
      if (cached) {
        logEvent(this.logger, 'Redis', 'cache.hit', 'REDIS_CACHE_HIT', { key: cacheKey });
        return JSON.parse(cached) as unknown;
      }
      logEvent(this.logger, 'Redis', 'cache.miss', 'REDIS_CACHE_MISS', { key: cacheKey });
    } catch (error) {
      logWarnEvent(this.logger, 'Redis', 'cache.read.failed', 'REDIS_CACHE_READ_FAILED', {
        key: cacheKey,
        reason: reasonOf(error),
      });
    }

    const [parcel] = await db
      .select({
        id: parcels.id,
        trackingNo: parcels.trackingNo,
        status: parcels.status,
        area: parcels.area,
      })
      .from(parcels)
      .where(eq(parcels.trackingNo, trackingNo))
      .limit(1);

    if (!parcel) throw new NotFoundException('Tracking number not found');

    const events = await db
      .select({
        status: parcelEvents.status,
        note: parcelEvents.note,
        reasonCode: parcelEvents.reasonCode,
        createdAt: parcelEvents.createdAt,
      })
      .from(parcelEvents)
      .where(eq(parcelEvents.parcelId, parcel.id))
      .orderBy(asc(parcelEvents.createdAt), asc(parcelEvents.id));

    const timeline: TrackEvent[] = events;
    const payload = {
      trackingNo: parcel.trackingNo,
      status: parcel.status,
      area: parcel.area,
      timeline,
      // `events` mirrors `timeline` for clients that use the shorter name.
      events: timeline,
    };

    try {
      await this.redis.client.set(cacheKey, JSON.stringify(payload), 'EX', 60);
      logEvent(this.logger, 'Redis', 'cache.set', 'REDIS_CACHE_SET', {
        key: cacheKey,
        ttlSeconds: 60,
      });
    } catch (error) {
      logWarnEvent(this.logger, 'Redis', 'cache.write.failed', 'REDIS_CACHE_WRITE_FAILED', {
        key: cacheKey,
        reason: reasonOf(error),
      });
    }

    return payload;
  }
}
