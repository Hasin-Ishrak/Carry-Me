import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { and, asc, desc, eq, gte, isNotNull, sql } from 'drizzle-orm';

import {
  EXPORT_LIMIT_PER_DAY,
  EXPORT_WINDOW_HOURS,
  type AuthUser,
} from '../common/domain';
import { calculateDayEarnings, dailyRate, RIDER_PAY } from '../common/earnings';
import { logEvent, logWarnEvent, logErrorEvent, reasonOf } from '../common/log';
import { getTimeZone, hoursAgo, localDateString } from '../common/time';
import { db } from '../db/client';
import {
  merchantDailySummaries,
  parcelEvents,
  parcels,
  reportExports,
  users,
} from '../db/schema';

const ANALYTICS_KIND = 'ANALYTICS';

@Injectable()
export class ReportsService {
  private readonly logger = new Logger(ReportsService.name);

  list(user: AuthUser) {
    const query = db
      .select({
        id: merchantDailySummaries.id,
        merchantId: merchantDailySummaries.merchantId,
        merchantName: users.name,
        date: merchantDailySummaries.date,
        totalOrders: merchantDailySummaries.totalOrders,
        prepaidOrders: merchantDailySummaries.prepaidOrders,
        delivered: merchantDailySummaries.delivered,
        failed: merchantDailySummaries.failed,
        codCollected: merchantDailySummaries.codCollected,
        revenue: merchantDailySummaries.revenue,
        topZone: merchantDailySummaries.topZone,
        topZoneOrders: merchantDailySummaries.topZoneOrders,
      })
      .from(merchantDailySummaries)
      .leftJoin(users, eq(users.id, merchantDailySummaries.merchantId));

    return (user.role === 'MERCHANT'
      ? query.where(eq(merchantDailySummaries.merchantId, user.id))
      : query
    ).orderBy(desc(merchantDailySummaries.date));
  }

  async analytics(user: AuthUser, days: number) {
    const range = Math.min(90, Math.max(7, Math.round(days) || 30));
    const from = hoursAgo(range * 24);
    const scope = user.role === 'MERCHANT' ? eq(parcels.merchantId, user.id) : undefined;
    const where = scope ? and(gte(parcels.createdAt, from), scope) : gte(parcels.createdAt, from);
    const dayExpr = sql<string>`to_char(${parcels.createdAt} at time zone ${getTimeZone()}::text, 'YYYY-MM-DD')`;

    const [totalsRows, dailyRows, statusRows, areaRows, paymentRows] = await Promise.all([
      db
        .select({
          orders: sql<number>`count(*)`.mapWith(Number),
          delivered:
            sql<number>`count(*) filter (where ${parcels.status} = 'DELIVERED')`.mapWith(Number),
          failed:
            sql<number>`count(*) filter (where ${parcels.status} = 'FAILED')`.mapWith(Number),
          prepaid:
            sql<number>`count(*) filter (where ${parcels.paymentType} = 'PREPAID')`.mapWith(Number),
          codCollected:
            sql<number>`coalesce(sum(case when ${parcels.status} = 'DELIVERED' and ${parcels.paymentType} = 'COD' then ${parcels.codAmount} else 0 end), 0)`.mapWith(
              Number,
            ),
        })
        .from(parcels)
        .where(where),
      db
        .select({
          date: dayExpr,
          orders: sql<number>`count(*)`.mapWith(Number),
          delivered:
            sql<number>`count(*) filter (where ${parcels.status} = 'DELIVERED')`.mapWith(Number),
          failed:
            sql<number>`count(*) filter (where ${parcels.status} = 'FAILED')`.mapWith(Number),
          codCollected:
            sql<number>`coalesce(sum(case when ${parcels.status} = 'DELIVERED' and ${parcels.paymentType} = 'COD' then ${parcels.codAmount} else 0 end), 0)`.mapWith(
              Number,
            ),
        })
        .from(parcels)
        .where(where)
        // Positional grouping avoids PostgreSQL treating repeated parameter
        // placeholders as separate expressions.
        .groupBy(sql`1`)
        .orderBy(sql`1`),
      db
        .select({
          status: parcels.status,
          count: sql<number>`count(*)`.mapWith(Number),
        })
        .from(parcels)
        .where(where)
        .groupBy(parcels.status),
      db
        .select({
          area: parcels.area,
          orders: sql<number>`count(*)`.mapWith(Number),
        })
        .from(parcels)
        .where(and(where, isNotNull(parcels.area)))
        .groupBy(parcels.area)
        .orderBy(desc(sql`count(*)`))
        .limit(8),
      db
        .select({
          paymentType: parcels.paymentType,
          orders: sql<number>`count(*)`.mapWith(Number),
          amount:
            sql<number>`coalesce(sum(${parcels.codAmount}), 0)`.mapWith(Number),
        })
        .from(parcels)
        .where(where)
        .groupBy(parcels.paymentType),
    ]).catch((error: unknown) => {
      logErrorEvent(this.logger, 'Reports', 'analytics.failed', 'REPORT_ANALYTICS_FAILED', {
        userId: user.id,
        days: range,
        reason: reasonOf(error),
      });
      throw error;
    });

    const totals = totalsRows[0] ?? {
      orders: 0,
      delivered: 0,
      failed: 0,
      prepaid: 0,
      codCollected: 0,
    };

    const dailyByDate = new Map(dailyRows.map((row) => [row.date, row]));
    const daily = Array.from({ length: range }, (_, offset) => {
      const date = localDateString(hoursAgo((range - 1 - offset) * 24));
      return (
        dailyByDate.get(date) ?? {
          date,
          orders: 0,
          delivered: 0,
          failed: 0,
          codCollected: 0,
        }
      );
    });

    return {
      days: range,
      from: from.toISOString(),
      to: new Date().toISOString(),
      totals: {
        ...totals,
        revenue: totals.codCollected,
        successRate:
          totals.delivered + totals.failed > 0
            ? Math.round((totals.delivered / (totals.delivered + totals.failed)) * 100)
            : 0,
      },
      daily,
      statusMix: statusRows,
      topAreas: areaRows.map((row) => ({ area: row.area ?? 'Unassigned', orders: row.orders })),
      paymentMix: paymentRows,
    };
  }

  async riderEarnings(user: AuthUser, days: number) {
    const range = Math.min(90, Math.max(7, Math.round(days) || 30));
    const from = hoursAgo(range * 24);

    const rows = await db
      .select({
        date: sql<string>`to_char(${parcelEvents.createdAt} at time zone ${getTimeZone()}::text, 'YYYY-MM-DD')`,
        delivered: sql<number>`count(*)`.mapWith(Number),
      })
      .from(parcelEvents)
      .innerJoin(parcels, eq(parcels.id, parcelEvents.parcelId))
      .where(
        and(
          eq(parcels.riderId, user.id),
          eq(parcelEvents.status, 'DELIVERED'),
          gte(parcelEvents.createdAt, from),
        ),
      )
      .groupBy(sql`1`)
      .orderBy(sql`1`)
      .catch((error: unknown) => {
        logErrorEvent(this.logger, 'Reports', 'rider.earnings.failed', 'REPORT_RIDER_EARNINGS_FAILED', {
          userId: user.id,
          days: range,
          reason: reasonOf(error),
        });
        throw error;
      });

    const deliveredByDate = new Map(rows.map((row) => [row.date, row.delivered]));
    const daily = Array.from({ length: range }, (_, offset) => {
      const date = localDateString(hoursAgo((range - 1 - offset) * 24));
      const delivered = deliveredByDate.get(date) ?? 0;
      return { date, delivered, ...calculateDayEarnings(delivered) };
    });

    const today = localDateString(new Date());
    const todayDelivered = deliveredByDate.get(today) ?? 0;
    const todayEarnings = calculateDayEarnings(todayDelivered).earnings;
    const todayRate = dailyRate(todayDelivered);
    const remainingToTier = Math.max(0, RIDER_PAY.threshold + 1 - todayDelivered);

    let delivered = 0;
    let earnings = 0;
    for (const day of daily) {
      delivered += day.delivered;
      earnings += day.earnings;
    }

    const totals = {
      delivered,
      earnings,
      todayDelivered,
      todayEarnings,
      todayRate,
      remainingToTier,
    };

    logEvent(this.logger, 'Reports', 'rider.earnings.read', 'REPORT_RIDER_EARNINGS_READ', {
      userId: user.id,
      days: range,
      delivered: totals.delivered,
    });

    return {
      days: range,
      from: from.toISOString(),
      to: new Date().toISOString(),
      rates: RIDER_PAY,
      totals,
      daily,
    };
  }

  async quota(user: AuthUser) {
    const since = hoursAgo(EXPORT_WINDOW_HOURS);
    const rows = await db
      .select({ id: reportExports.id, createdAt: reportExports.createdAt })
      .from(reportExports)
      .where(
        and(
          eq(reportExports.userId, user.id),
          eq(reportExports.kind, ANALYTICS_KIND),
          gte(reportExports.createdAt, since),
        ),
      )
      .orderBy(asc(reportExports.createdAt));

    const oldest = rows[0];
    return {
      limit: EXPORT_LIMIT_PER_DAY,
      used: rows.length,
      remaining: Math.max(0, EXPORT_LIMIT_PER_DAY - rows.length),
      windowHours: EXPORT_WINDOW_HOURS,
      resetsAt: oldest
        ? new Date(oldest.createdAt.getTime() + EXPORT_WINDOW_HOURS * 3_600_000).toISOString()
        : null,
    };
  }

  async reserveExport(user: AuthUser) {
    const result = await db.transaction(async (tx) => {
      // Serialize reservations per merchant so two clicks cannot exceed the limit.
      await tx.execute(sql`select id from users where id = ${user.id} for update`);

      const since = hoursAgo(EXPORT_WINDOW_HOURS);
      const rows = await tx
        .select({ id: reportExports.id, createdAt: reportExports.createdAt })
        .from(reportExports)
        .where(
          and(
            eq(reportExports.userId, user.id),
            eq(reportExports.kind, ANALYTICS_KIND),
            gte(reportExports.createdAt, since),
          ),
        )
        .orderBy(asc(reportExports.createdAt));

      if (rows.length >= EXPORT_LIMIT_PER_DAY) {
        return {
          blocked: true as const,
          used: rows.length,
          resetsAt: new Date(
            rows[0].createdAt.getTime() + EXPORT_WINDOW_HOURS * 3_600_000,
          ).toISOString(),
        };
      }

      const [row] = await tx
        .insert(reportExports)
        .values({ userId: user.id, kind: ANALYTICS_KIND })
        .returning({ id: reportExports.id, createdAt: reportExports.createdAt });

      return { blocked: false as const, row, used: rows.length + 1 };
    });

    if (result.blocked) {
      logWarnEvent(this.logger, 'Reports', 'quota.blocked', 'REPORT_QUOTA_BLOCKED', {
        userId: user.id,
        used: result.used,
        limit: EXPORT_LIMIT_PER_DAY,
        resetsAt: result.resetsAt,
      });
      throw new HttpException(
        `Analytics PDF limit reached. You can export ${EXPORT_LIMIT_PER_DAY} reports every ${EXPORT_WINDOW_HOURS} hours. Next slot opens at ${result.resetsAt}.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    logEvent(this.logger, 'Reports', 'quota.reserved', 'REPORT_QUOTA_RESERVED', {
      userId: user.id,
      exportId: result.row.id,
      used: result.used,
      limit: EXPORT_LIMIT_PER_DAY,
    });

    return {
      id: result.row.id,
      createdAt: result.row.createdAt.toISOString(),
      limit: EXPORT_LIMIT_PER_DAY,
      used: result.used,
      remaining: Math.max(0, EXPORT_LIMIT_PER_DAY - result.used),
    };
  }

  async releaseExport(user: AuthUser, exportId: string) {
    const [row] = await db
      .delete(reportExports)
      .where(
        and(
          eq(reportExports.id, exportId),
          eq(reportExports.userId, user.id),
          eq(reportExports.kind, ANALYTICS_KIND),
        ),
      )
      .returning({ id: reportExports.id });

    if (row) {
      logEvent(this.logger, 'Reports', 'quota.released', 'REPORT_QUOTA_RELEASED', {
        userId: user.id,
        exportId: row.id,
      });
    }
    return { released: Boolean(row), ...(await this.quota(user)) };
  }
}
