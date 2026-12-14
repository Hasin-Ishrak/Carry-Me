import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import type Redis from 'ioredis';

import { nextLocalTenAm, hoursFromNow } from '../common/time';
import { RedisService } from '../redis/redis.service';
import {
  JOB_AUTO_CANCEL,
  JOB_INTAKE,
  JOB_RETRY_DELIVERY,
  QUEUE_INTAKE,
  QUEUE_SCHEDULE,
  autoCancelJobId,
  envNumber,
  intakeJobId,
  retryDeliveryJobId,
  type IntakeJobData,
  type ScheduleJobData,
} from './queue.constants';

@Injectable()
export class QueuesService implements OnModuleDestroy {
  private readonly logger = new Logger(QueuesService.name);
  private readonly intakeConnection: Redis;
  private readonly scheduleConnection: Redis;

  // CONCEPT: Message queue - API producers only. Consumers live in the worker entrypoint.
  private readonly intakeQueue: Queue<IntakeJobData>;
  private readonly scheduleQueue: Queue<ScheduleJobData>;

  constructor(redis: RedisService) {
    this.intakeConnection = redis.createBullConnection();
    this.scheduleConnection = redis.createBullConnection();

    this.intakeQueue = new Queue<IntakeJobData>(QUEUE_INTAKE, {
      connection: this.intakeConnection,
    });
    this.scheduleQueue = new Queue<ScheduleJobData>(QUEUE_SCHEDULE, {
      connection: this.scheduleConnection,
    });
  }

  async enqueueIntake(
    jobs: IntakeJobData[],
    releaseAt: Date,
  ): Promise<void> {
    const delay = Math.max(0, releaseAt.getTime() - Date.now());
    await this.intakeQueue.addBulk(
      jobs.map((data) => ({
        name: JOB_INTAKE,
        data,
        opts: {
          jobId: intakeJobId(data.trackingNo),
          delay,
          attempts: 3,
          backoff: { type: 'exponential', delay: 2000 },
          removeOnComplete: true,
        },
      })),
    );
    this.logger.log(`Queued ${jobs.length} intake job(s) for ${releaseAt.toISOString()}`);
  }

  /** CONCEPT: Scheduler - fixed job id, fires once if the parcel is still uncollected. */
  async schedulePickupTimeout(parcelId: string): Promise<void> {
    const hours = envNumber('PICKUP_TIMEOUT_HOURS', 48);
    await this.scheduleQueue.add(
      JOB_AUTO_CANCEL,
      { parcelId },
      {
        jobId: autoCancelJobId(parcelId),
        delay: Math.max(0, hoursFromNow(hours).getTime() - Date.now()),
        removeOnComplete: true,
        removeOnFail: true,
      },
    );
  }

  /** CONCEPT: Scheduler - the retry attempt runs at 10:00 local time the next day. */
  async scheduleRetryDelivery(parcelId: string): Promise<void> {
    const releaseAt = nextLocalTenAm();
    await this.scheduleQueue.add(
      JOB_RETRY_DELIVERY,
      { parcelId },
      {
        jobId: retryDeliveryJobId(parcelId),
        delay: Math.max(0, releaseAt.getTime() - Date.now()),
        removeOnComplete: true,
        removeOnFail: true,
      },
    );
    this.logger.log(`Retry delivery for ${parcelId} scheduled at ${releaseAt.toISOString()}`);
  }

  async getFailedIntakeJobs() {
    const jobs = await this.intakeQueue.getFailed(0, 100);
    return jobs.map((job) => ({
      id: job.id ?? '',
      data: job.data,
      failedReason: job.failedReason,
      attemptsMade: job.attemptsMade,
      timestamp: job.timestamp,
    }));
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([this.intakeQueue.close(), this.scheduleQueue.close()]);
    this.intakeConnection.disconnect();
    this.scheduleConnection.disconnect();
  }
}
