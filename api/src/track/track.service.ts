import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';

import type { FailureReason, ParcelStatus } from '../common/domain';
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
      if (cached) return JSON.parse(cached) as unknown;
    } catch (error) {
      this.logger.warn(`Tracking cache read failed: ${String(error)}`);
    }

    const [parcel] = await db
      .select({ id: parcels.id, trackingNo: parcels.trackingNo, status: parcels.status })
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
      timeline,
      // `events` mirrors `timeline` for clients that use the shorter name.
      events: timeline,
    };

    try {
      await this.redis.client.set(cacheKey, JSON.stringify(payload), 'EX', 60);
    } catch (error) {
      this.logger.warn(`Tracking cache write failed: ${String(error)}`);
    }

    return payload;
  }
}
