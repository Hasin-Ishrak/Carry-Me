import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Worker } from 'bullmq';
import type Redis from 'ioredis';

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

        if (job.name === JOB_AUTO_CANCEL) {
          const changed = await statusService.changeStatus(parcelId, 'CANCELLED', {
            source: 'scheduler',
            actorId: null,
            note: 'Auto-cancelled after pickup timeout',
            expectedStatuses: ['PENDING', 'APPROVED'],
          });
          if (!changed) {
            this.logger.log(
              `Skipped pickup timeout for ${parcelId}: no longer PENDING or APPROVED`,
            );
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
            this.logger.log(`Skipped delivery retry for ${parcelId}: no longer FAILED`);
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
      this.logger.error(
        `Schedule job ${job?.id ?? 'unknown'} failed: ${error.message}`,
      );
    });

    this.logger.log(`Listening on ${QUEUE_SCHEDULE}`);
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker.close();
    this.connection.disconnect();
  }
}
