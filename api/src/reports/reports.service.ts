import { Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';

import type { AuthUser } from '../common/domain';
import { db } from '../db/client';
import { merchantDailySummaries, users } from '../db/schema';

@Injectable()
export class ReportsService {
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
}
