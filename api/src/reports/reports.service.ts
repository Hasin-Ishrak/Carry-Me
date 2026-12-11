import { Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';

import type { AuthUser } from '../common/domain';
import { db } from '../db/client';
import { merchantDailySummaries } from '../db/schema';

@Injectable()
export class ReportsService {
  list(user: AuthUser) {
    const query = db
      .select({
        id: merchantDailySummaries.id,
        merchantId: merchantDailySummaries.merchantId,
        date: merchantDailySummaries.date,
        delivered: merchantDailySummaries.delivered,
        failed: merchantDailySummaries.failed,
        codCollected: merchantDailySummaries.codCollected,
      })
      .from(merchantDailySummaries);

    return (user.role === 'MERCHANT'
      ? query.where(eq(merchantDailySummaries.merchantId, user.id))
      : query
    ).orderBy(desc(merchantDailySummaries.date));
  }
}
