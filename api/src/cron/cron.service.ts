import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { randomUUID } from 'node:crypto';
import { and, eq, gte, lt, sql } from 'drizzle-orm';

import { localDateString, localDayBounds, getTimeZone, hoursAgo } from '../common/time';
import { db } from '../db/client';
import { merchantDailySummaries, parcelEvents, parcels, users } from '../db/schema';
import { RedisService } from '../redis/redis.service';
import { envNumber } from '../queues/queue.constants';

@Injectable()
export class CronService {
  private readonly logger = new Logger(CronService.name);

  constructor(private readonly redis: RedisService) {}

  // CONCEPT: Cron - worker-only background sweep, guarded by a Redis lock.
  @Cron('*/15 * * * *')
  async markStuckParcels(): Promise<void> {
    await this.withLock('cron:stuck-parcels', 14 * 60 * 1000, async () => {
      const cutoff = hoursAgo(envNumber('STUCK_HOURS', 8));
      const updated = await db
        .update(parcels)
        .set({ isDelayed: true })
        .where(
          and(
            eq(parcels.status, 'OUT_FOR_DELIVERY'),
            eq(parcels.isDelayed, false),
            lt(parcels.updatedAt, cutoff),
          ),
        )
        .returning({ id: parcels.id });

      this.logger.log(`Marked ${updated.length} parcel(s) delayed`);
    });
  }

  // CONCEPT: Cron - closes the local operating day at 23:55 in the configured TZ.
  @Cron('55 23 * * *', { timeZone: getTimeZone() })
  async closeDailySummaries(): Promise<void> {
    await this.withLock('cron:daily-summaries', 10 * 60 * 1000, async () => {
      const now = new Date();
      const date = localDateString(now);
      const { start, end } = localDayBounds(now);

      await db.transaction(async (tx) => {
        const merchants = await tx
          .select({ id: users.id })
          .from(users)
          .where(eq(users.role, 'MERCHANT'));

        const aggregates = await tx
          .select({
            merchantId: parcels.merchantId,
            delivered: sql<number>`count(*) filter (where ${parcelEvents.status} = 'DELIVERED')`.mapWith(
              Number,
            ),
            failed: sql<number>`count(*) filter (where ${parcelEvents.status} = 'FAILED')`.mapWith(
              Number,
            ),
            codCollected: sql<number>`coalesce(sum(case when ${parcelEvents.status} = 'DELIVERED' then ${parcels.codAmount} else 0 end), 0)`.mapWith(
              Number,
            ),
          })
          .from(parcelEvents)
          .innerJoin(parcels, eq(parcelEvents.parcelId, parcels.id))
          .where(
            and(
              gte(parcelEvents.createdAt, start),
              lt(parcelEvents.createdAt, end),
            ),
          )
          .groupBy(parcels.merchantId);

        const byMerchant = new Map(aggregates.map((row) => [row.merchantId, row]));

        if (merchants.length === 0) return;

        await tx
          .insert(merchantDailySummaries)
          .values(
            merchants.map((merchant) => {
              const aggregate = byMerchant.get(merchant.id);
              return {
                merchantId: merchant.id,
                date,
                delivered: aggregate?.delivered ?? 0,
                failed: aggregate?.failed ?? 0,
                codCollected: aggregate?.codCollected ?? 0,
              };
            }),
          )
          .onConflictDoUpdate({
            target: [merchantDailySummaries.merchantId, merchantDailySummaries.date],
            set: {
              delivered: sql`excluded.delivered`,
              failed: sql`excluded.failed`,
              codCollected: sql`excluded.cod_collected`,
            },
          });
      });

      this.logger.log(`Closed merchant daily summaries for ${date}`);
    });
  }

  private async withLock(
    key: string,
    ttlMs: number,
    work: () => Promise<void>,
  ): Promise<void> {
    const token = randomUUID();

    try {
      // CONCEPT: Redis - SET NX PX gives a non-blocking distributed lock.
      const acquired = await this.redis.client.set(key, token, 'PX', ttlMs, 'NX');
      if (acquired !== 'OK') {
        this.logger.log(`Skipping ${key}: lock held`);
        return;
      }
    } catch (error) {
      this.logger.error(`Could not acquire ${key}: ${String(error)}`);
      return;
    }

    try {
      await work();
    } catch (error) {
      this.logger.error(`Cron job ${key} failed: ${String(error)}`);
    } finally {
      try {
        await this.redis.client.eval(
          'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end',
          1,
          key,
          token,
        );
      } catch (error) {
        this.logger.warn(`Could not release ${key}: ${String(error)}`);
      }
    }
  }
}
