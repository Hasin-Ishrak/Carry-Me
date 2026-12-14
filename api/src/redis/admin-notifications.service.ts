import { Injectable, Logger } from '@nestjs/common';

import { logEvent, logWarnEvent } from '../common/log';
import { RedisService } from './redis.service';

export interface RiderDeclineNotice {
  id: string;
  parcelId: string;
  trackingNo: string;
  riderId: string | null;
  riderName: string;
  reason: string;
  note: string | null;
  createdAt: string;
}

const DECLINE_KEY = 'admin:rider-declines';
const MAX_ENTRIES = 100;
const TTL_SECONDS = 7 * 24 * 60 * 60;

@Injectable()
export class AdminNotificationsService {
  private readonly logger = new Logger(AdminNotificationsService.name);

  constructor(private readonly redis: RedisService) {}

  async addRiderDecline(notice: RiderDeclineNotice): Promise<void> {
    try {
      await this.redis.client
        .multi()
        .lpush(DECLINE_KEY, JSON.stringify(notice))
        .ltrim(DECLINE_KEY, 0, MAX_ENTRIES - 1)
        .expire(DECLINE_KEY, TTL_SECONDS)
        .exec();
      logEvent(this.logger, 'Redis', 'assignment.declined', 'REDIS_RIDER_DECLINE_PUSHED', {
        trackingNo: notice.trackingNo,
        riderId: notice.riderId ?? 'unknown',
        reason: notice.reason,
      });
    } catch (error) {
      logWarnEvent(this.logger, 'Redis', 'assignment.declined.failed', 'REDIS_RIDER_DECLINE_FAILED', {
        trackingNo: notice.trackingNo,
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async listRiderDeclines(): Promise<RiderDeclineNotice[]> {
    try {
      const rows = await this.redis.client.lrange(DECLINE_KEY, 0, MAX_ENTRIES - 1);
      return rows.flatMap((row) => {
        try {
          return [JSON.parse(row) as RiderDeclineNotice];
        } catch {
          return [];
        }
      });
    } catch {
      return [];
    }
  }

  async clearRiderDeclines(): Promise<{ cleared: boolean }> {
    try {
      await this.redis.client.del(DECLINE_KEY);
      logEvent(this.logger, 'Redis', 'assignment.declines.cleared', 'REDIS_RIDER_DECLINES_CLEARED');
    } catch {
      // The banner simply refreshes on the next poll.
    }
    return { cleared: true };
  }
}
