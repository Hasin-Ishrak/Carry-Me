import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { eq } from 'drizzle-orm';

import {
  canTransition,
  isFinalStatus,
  type FailureReason,
  type ParcelSource,
  type ParcelStatus,
} from '../common/domain';
import { db } from '../db/client';
import { parcelEvents, parcels, type Parcel } from '../db/schema';
import { envNumber } from '../queues/queue.constants';
import { QueuesService } from '../queues/queues.service';
import { RedisService } from '../redis/redis.service';

export interface ChangeStatusOptions {
  source: ParcelSource;
  actorId: string | null;
  note?: string | null;
  /** Jobs pass the state they expect; a mismatch is a no-op instead of an error. */
  expectedStatus?: ParcelStatus;
  /** Jobs that accept more than one current state list them here. */
  expectedStatuses?: ParcelStatus[];
  reasonCode?: FailureReason | null;
  /** Clears or replaces the rider in the same locked transaction. */
  riderId?: string | null;
}

@Injectable()
export class ParcelStatusService {
  private readonly logger = new Logger(ParcelStatusService.name);

  constructor(
    private readonly queues: QueuesService,
    private readonly redis: RedisService,
  ) {}

  async changeStatus(
    parcelId: string,
    to: ParcelStatus,
    options: ChangeStatusOptions,
  ): Promise<Parcel | null> {
    const updated = await db.transaction(async (tx) => {
      const [parcel] = await tx
        .select()
        .from(parcels)
        .where(eq(parcels.id, parcelId))
        .for('update');

      if (!parcel) throw new NotFoundException('Parcel not found');

      if (options.expectedStatus && parcel.status !== options.expectedStatus) {
        return null;
      }

      if (
        options.expectedStatuses &&
        !options.expectedStatuses.includes(parcel.status)
      ) {
        return null;
      }

      if (isFinalStatus(parcel.status)) {
        throw new BadRequestException('Parcel is already in a final state');
      }

      if (!canTransition(parcel.status, to)) {
        throw new BadRequestException(
          `Invalid status transition: ${parcel.status} -> ${to}`,
        );
      }

      // FAILED -> OUT_FOR_DELIVERY is exclusively a scheduler retry.
      if (
        parcel.status === 'FAILED' &&
        to === 'OUT_FOR_DELIVERY' &&
        options.source !== 'scheduler'
      ) {
        throw new ForbiddenException(
          'Failed parcels can only be retried by the scheduler',
        );
      }

      if (to === 'FAILED' && options.reasonCode == null) {
        throw new BadRequestException(
          'Choose a failure reason before marking this attempt failed.',
        );
      }

      const attempts = to === 'FAILED' ? parcel.attempts + 1 : parcel.attempts;
      const offerMinutes = envNumber('RIDER_RESPONSE_MINUTES', 15);
      const offerExpiresAt =
        to === 'ASSIGNED' ? new Date(Date.now() + offerMinutes * 60_000) : null;

      const [row] = await tx
        .update(parcels)
        .set({
          status: to,
          attempts,
          isDelayed: false,
          updatedAt: new Date(),
          offerExpiresAt,
          ...(options.riderId !== undefined ? { riderId: options.riderId } : {}),
        })
        .where(eq(parcels.id, parcelId))
        .returning();

      await tx.insert(parcelEvents).values({
        parcelId,
        status: to,
        actorId: options.actorId,
        note: options.note ?? null,
        reasonCode: options.reasonCode ?? null,
      });

      return row;
    });

    if (!updated) return null;

    // CONCEPT: Redis - a status change invalidates the public tracking cache.
    try {
      await this.redis.client.del(`track:${updated.trackingNo}`);
    } catch (error) {
      this.logger.warn(`Tracking cache invalidation failed: ${String(error)}`);
    }

    // CONCEPT: Scheduler hooks run only after the status transaction commits.
    let result = updated;
    try {
      if (updated.status === 'FAILED') {
        if (updated.attempts === 1) {
          await this.queues.scheduleRetryDelivery(updated.id);
        } else if (updated.attempts >= 2) {
          const returned = await this.changeStatus(updated.id, 'RETURNED', {
            source: 'scheduler',
            actorId: null,
            note: 'Auto-returned after two failed delivery attempts',
          });
          if (returned) result = returned;
        }
      }
    } catch (error) {
      this.logger.error(`Scheduler hook failed for ${updated.id}: ${String(error)}`);
    }

    return result;
  }
}
