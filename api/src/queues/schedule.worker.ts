import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Worker } from 'bullmq';
import { eq } from 'drizzle-orm';
import type Redis from 'ioredis';

import { logErrorEvent, logEvent, logWarnEvent, reasonOf } from '../common/log';
import { db } from '../db/client';
import { parcels, users } from '../db/schema';
import { ParcelStatusService } from '../parcels/parcel-status.service';
import { AdminNotificationsService } from '../redis/admin-notifications.service';
import { RedisService } from '../redis/redis.service';
import {
  JOB_AUTO_CANCEL,
  JOB_RETRY_DELIVERY,
  JOB_RIDER_RESPONSE,
  QUEUE_SCHEDULE,
  type ScheduleJobData,
} from './queue.constants';

@Injectable()
export class ScheduleWorker implements OnModuleDestroy {
  private readonly logger = new Logger(ScheduleWorker.name);
  private readonly connection: Redis;
  private readonly worker: Worker<ScheduleJobData>;

  constructor(
    statusService: ParcelStatusService,
    redis: RedisService,
    private readonly notifications: AdminNotificationsService,
  ) {
    this.connection = redis.createBullConnection();

    // CONCEPT: Scheduler - delayed jobs are idempotent and re-check current state.
    this.worker = new Worker<ScheduleJobData>(
      QUEUE_SCHEDULE,
      async (job) => {
        const { parcelId } = job.data;

        logEvent(this.logger, 'Queue', 'scheduler.fired', 'QUEUE_SCHEDULE_FIRED', {
          queue: QUEUE_SCHEDULE,
          job: job.name,
          jobId: job.id ?? '',
          parcelId,
        });

        if (job.name === JOB_AUTO_CANCEL) {
          const changed = await statusService.changeStatus(parcelId, 'CANCELLED', {
            source: 'scheduler',
            actorId: null,
            note: 'Auto-cancelled after pickup timeout',
            expectedStatuses: ['PENDING', 'APPROVED', 'ASSIGNED'],
          });
          if (!changed) {
            logWarnEvent(this.logger, 'Queue', 'scheduler.skipped', 'QUEUE_SCHEDULE_SKIPPED', {
              job: JOB_AUTO_CANCEL,
              parcelId,
              reason: 'parcel already moved on',
            });
          }
          return;
        }

        if (job.name === JOB_RETRY_DELIVERY) {
          const changed = await statusService.changeStatus(
            parcelId,
            'OUT_FOR_DELIVERY',
            {
              source: 'scheduler',
              actorId: null,
              note: 'Retry delivery scheduled after failed attempt',
              expectedStatus: 'FAILED',
            },
          );
          if (!changed) {
            logWarnEvent(this.logger, 'Queue', 'scheduler.skipped', 'QUEUE_SCHEDULE_SKIPPED', {
              job: JOB_RETRY_DELIVERY,
              parcelId,
              reason: 'parcel no longer FAILED',
            });
          }
          return;
        }

        if (job.name === JOB_RIDER_RESPONSE) {
          const [parcel] = await db
            .select({
              id: parcels.id,
              status: parcels.status,
              trackingNo: parcels.trackingNo,
              riderId: parcels.riderId,
            })
            .from(parcels)
            .where(eq(parcels.id, parcelId))
            .limit(1);

          if (!parcel || parcel.status !== 'ASSIGNED') {
            logWarnEvent(this.logger, 'Queue', 'scheduler.skipped', 'QUEUE_SCHEDULE_SKIPPED', {
              job: JOB_RIDER_RESPONSE,
              parcelId,
              reason: 'parcel is no longer awaiting a rider response',
            });
            return;
          }

          const [rider] = parcel.riderId
            ? await db
                .select({ id: users.id, name: users.name })
                .from(users)
                .where(eq(users.id, parcel.riderId))
                .limit(1)
            : [];

          const changed = await statusService.changeStatus(parcelId, 'APPROVED', {
            source: 'scheduler',
            actorId: null,
            note: 'Rider did not answer the assignment in time',
            expectedStatus: 'ASSIGNED',
            riderId: null,
          });

          if (!changed) {
            logWarnEvent(this.logger, 'Queue', 'scheduler.skipped', 'QUEUE_SCHEDULE_SKIPPED', {
              job: JOB_RIDER_RESPONSE,
              parcelId,
              reason: 'parcel changed before the offer expired',
            });
            return;
          }

          await this.notifications.addRiderDecline({
            id: `${parcelId}:${Date.now()}`,
            parcelId,
            trackingNo: parcel.trackingNo,
            riderId: rider?.id ?? null,
            riderName: rider?.name ?? 'Rider',
            reason: 'No response before the offer expired',
            note: null,
            createdAt: new Date().toISOString(),
          });

          logEvent(this.logger, 'Assignments', 'offer.timeout', 'RIDER_OFFER_TIMEOUT', {
            parcelId,
            trackingNo: parcel.trackingNo,
            riderId: rider?.id ?? 'unknown',
          });
          return;
        }

        throw new Error(`Unknown schedule job: ${job.name}`);
      },
      {
        connection: this.connection,
        concurrency: 5,
      },
    );

    this.worker.on('active', (job) => {
      logEvent(this.logger, 'Queue', 'scheduler.active', 'QUEUE_SCHEDULE_ACTIVE', {
        jobId: job.id ?? '',
        job: job.name,
        parcelId: job.data.parcelId,
      });
    });

    this.worker.on('stalled', (jobId, prev) => {
      logWarnEvent(this.logger, 'Queue', 'scheduler.stalled', 'QUEUE_SCHEDULE_STALLED', {
        jobId,
        prev,
        reason: 'job stalled',
      });
    });

    this.worker.on('error', (error) => {
      logErrorEvent(this.logger, 'Queue', 'scheduler.worker.error', 'QUEUE_SCHEDULE_WORKER_ERROR', {
        queue: QUEUE_SCHEDULE,
        reason: reasonOf(error),
      });
    });

    this.worker.on('failed', (job, error) => {
      if (!job) return;
      logErrorEvent(this.logger, 'Queue', 'job.failed', 'QUEUE_SCHEDULE_JOB_FAILED', {
        jobId: job.id ?? '',
        job: job.name,
        parcelId: job.data.parcelId,
        attempt: job.attemptsMade,
        reason: reasonOf(error),
      });
    });

    this.worker.on('completed', (job) => {
      logEvent(this.logger, 'Queue', 'job.completed', 'QUEUE_SCHEDULE_COMPLETED', {
        jobId: job.id ?? '',
        job: job.name,
        parcelId: job.data.parcelId,
      });
    });

    this.logger.log(`Listening on ${QUEUE_SCHEDULE}`);
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker.close();
    this.connection.disconnect();
  }
}
