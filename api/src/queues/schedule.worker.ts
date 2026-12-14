import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Worker } from 'bullmq';
import type Redis from 'ioredis';

import { logErrorEvent, logEvent, logWarnEvent, reasonOf } from '../common/log';
import { ParcelStatusService } from '../parcels/parcel-status.service';
import { RedisService } from '../redis/redis.service';
import {
  JOB_AUTO_CANCEL,
  JOB_RETRY_DELIVERY,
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
            expectedStatuses: ['PENDING', 'APPROVED'],
          });
          if (!changed) {
            logWarnEvent(this.logger, 'Queue', 'scheduler.skipped', 'QUEUE_SCHEDULE_SKIPPED', {
              job: JOB_AUTO_CANCEL,
              parcelId,
              reason: 'parcel no longer PENDING or APPROVED',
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

        throw new Error(`Unknown schedule job: ${job.name}`);
      },
      {
        connection: this.connection,
        concurrency: 5,
      },
    );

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
