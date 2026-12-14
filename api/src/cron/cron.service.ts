import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { randomUUID } from 'node:crypto';
import { and, eq, gte, lt, sql } from 'drizzle-orm';

import { localDateString, localDayBounds, getTimeZone, hoursAgo } from '../common/time';
import {
  logErrorEvent,
  logEvent,
  logWarnEvent,
  reasonOf,
} from '../common/log';
import { db } from '../db/client';
import {
  merchantDailySummaries,
  parcelEvents,
  parcels,
  users,
  zones,
} from '../db/schema';
import { RedisService } from '../redis/redis.service';
import { envNumber } from '../queues/queue.constants';

@Injectable()
export class CronService {
  private readonly logger = new Logger(CronService.name);

  constructor(private readonly redis: RedisService) {}

  // CONCEPT: Cron - worker-only background sweep, guarded by a Redis lock.
  @Cron('*/15 * * * *')
  async markStuckParcels(): Promise<void> {
    await this.withLock('cron:stuck-parcels', 14 * 60 * 1000, 'mark-stuck-parcels', async () => {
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
    await this.withLock('cron:daily-summaries', 10 * 60 * 1000, 'close-daily-summaries', async () => {
      const now = new Date();
      await this.writeDailySummaries(now);
      this.logger.log(`Closed merchant daily summaries for ${localDateString(now)}`);
    });
  }

  // CONCEPT: Cron - finalizes the previous local day shortly after midnight.
  @Cron('5 0 * * *', { timeZone: getTimeZone() })
  async finalizePreviousDay(): Promise<void> {
    await this.withLock('cron:daily-summaries-final', 10 * 60 * 1000, 'finalize-previous-day', async () => {
      const todayStart = localDayBounds(new Date()).start;
      const target = new Date(todayStart.getTime() - 1);
      await this.writeDailySummaries(target);
      this.logger.log(
        `Finalized merchant daily summaries for ${localDateString(target)}`,
      );
    });
  }

  private async writeDailySummaries(target: Date): Promise<void> {
    const date = localDateString(target);
    const { start, end } = localDayBounds(target);

    await db.transaction(async (tx) => {
      const merchants = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.role, 'MERCHANT'));

      if (merchants.length === 0) return;

      const aggregates = await tx
        .select({
          merchantId: parcels.merchantId,
          delivered: sql<number>`count(*) filter (where ${parcelEvents.status} = 'DELIVERED')`.mapWith(
            Number,
          ),
          failed: sql<number>`count(*) filter (where ${parcelEvents.status} = 'FAILED')`.mapWith(
            Number,
          ),
          codCollected: sql<number>`coalesce(sum(case when ${parcelEvents.status} = 'DELIVERED' and ${parcels.paymentType} = 'COD' then ${parcels.codAmount} else 0 end), 0)`.mapWith(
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

      const created = await tx
        .select({
          merchantId: parcels.merchantId,
          totalOrders: sql<number>`count(*)`.mapWith(Number),
          prepaidOrders: sql<number>`count(*) filter (where ${parcels.paymentType} = 'PREPAID')`.mapWith(
            Number,
          ),
        })
        .from(parcels)
        .where(and(gte(parcels.createdAt, start), lt(parcels.createdAt, end)))
        .groupBy(parcels.merchantId);

      const createdByMerchant = new Map(
        created.map((row) => [row.merchantId, row]),
      );

      const zoneCounts = await tx
        .select({
          merchantId: parcels.merchantId,
          zoneName: zones.name,
          orders: sql<number>`count(*)`.mapWith(Number),
        })
        .from(parcels)
        .innerJoin(zones, eq(zones.id, parcels.zoneId))
        .where(and(gte(parcels.createdAt, start), lt(parcels.createdAt, end)))
        .groupBy(parcels.merchantId, zones.name);

      const topZones = new Map<string, { zoneName: string; orders: number }>();
      for (const row of zoneCounts) {
        const current = topZones.get(row.merchantId);
        if (
          !current ||
          row.orders > current.orders ||
          (row.orders === current.orders && row.zoneName < current.zoneName)
        ) {
          topZones.set(row.merchantId, {
            zoneName: row.zoneName,
            orders: row.orders,
          });
        }
      }

      await tx
        .insert(merchantDailySummaries)
        .values(
          merchants.map((merchant) => {
            const aggregate = byMerchant.get(merchant.id);
            const createdRow = createdByMerchant.get(merchant.id);
            const topZone = topZones.get(merchant.id);
            const codCollected = aggregate?.codCollected ?? 0;
            return {
              merchantId: merchant.id,
              date,
              totalOrders: createdRow?.totalOrders ?? 0,
              prepaidOrders: createdRow?.prepaidOrders ?? 0,
              delivered: aggregate?.delivered ?? 0,
              failed: aggregate?.failed ?? 0,
              codCollected,
              // PREPAID parcels store a zero COD amount, so revenue mirrors cash collected.
              revenue: codCollected,
              topZone: topZone?.zoneName ?? null,
              topZoneOrders: topZone?.orders ?? 0,
            };
          }),
        )
        .onConflictDoUpdate({
          target: [merchantDailySummaries.merchantId, merchantDailySummaries.date],
          set: {
            totalOrders: sql`excluded.total_orders`,
            prepaidOrders: sql`excluded.prepaid_orders`,
            delivered: sql`excluded.delivered`,
            failed: sql`excluded.failed`,
            codCollected: sql`excluded.cod_collected`,
            revenue: sql`excluded.revenue`,
            topZone: sql`excluded.top_zone`,
            topZoneOrders: sql`excluded.top_zone_orders`,
          },
        });
    });
  }

  private async withLock(
    key: string,
    ttlMs: number,
    job: string,
    work: () => Promise<void>,
  ): Promise<void> {
    const token = randomUUID();

    try {
      // CONCEPT: Redis - SET NX PX gives a non-blocking distributed lock.
      const acquired = await this.redis.client.set(key, token, 'PX', ttlMs, 'NX');
      if (acquired !== 'OK') {
        logWarnEvent(this.logger, 'Cron', 'lock.skipped', 'CRON_LOCK_HELD', {
          key,
          job,
          ttlMs,
        });
        this.logger.log(`Skipping ${key}: lock held`);
        return;
      }
      logEvent(this.logger, 'Cron', 'lock.acquired', 'CRON_LOCK_ACQUIRED', {
        key,
        job,
        ttlMs,
      });
    } catch (error) {
      logErrorEvent(this.logger, 'Cron', 'lock.error', 'CRON_LOCK_ERROR', {
        key,
        job,
        reason: reasonOf(error),
      });
      return;
    }

    const startedAt = Date.now();
    logEvent(this.logger, 'Cron', 'run.started', 'CRON_RUN_STARTED', { key, job });

    try {
      await work();
      logEvent(this.logger, 'Cron', 'run.finished', 'CRON_RUN_FINISHED', {
        key,
        job,
        durationMs: Date.now() - startedAt,
      });
    } catch (error) {
      logErrorEvent(this.logger, 'Cron', 'run.failed', 'CRON_RUN_FAILED', {
        key,
        job,
        durationMs: Date.now() - startedAt,
        reason: reasonOf(error),
      });
      this.logger.error(`Cron job ${key} failed: ${String(error)}`);
    } finally {
      try {
        await this.redis.client.eval(
          'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end',
          1,
          key,
          token,
        );
        logEvent(this.logger, 'Redis', 'lock.released', 'REDIS_LOCK_RELEASED', { key });
      } catch (error) {
        logWarnEvent(this.logger, 'Redis', 'lock.release.failed', 'REDIS_LOCK_RELEASE_FAILED', {
          key,
          reason: reasonOf(error),
        });
      }
    }
  }
}
