import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import type Redis from 'ioredis';

import { logErrorEvent, logEvent, reasonOf } from '../common/log';
import { nextLocalTenAm, hoursFromNow } from '../common/time';
import { RedisService } from '../redis/redis.service';
import {
  JOB_ATTACHMENT_FINALIZE,
  JOB_AUTO_CANCEL,
  JOB_INTAKE,
  JOB_RETRY_DELIVERY,
  JOB_RIDER_RESPONSE,
  QUEUE_ATTACHMENT,
  QUEUE_INTAKE,
  QUEUE_SCHEDULE,
  attachmentJobId,
  autoCancelJobId,
  envNumber,
  intakeJobId,
  retryDeliveryJobId,
  riderResponseJobId,
  type AttachmentJobData,
  type IntakeJobData,
  type ScheduleJobData,
} from './queue.constants';

/** Intake jobs that exist only in Redis, before any parcel row is written. */
export interface QueuedIntakeJob {
  id: string;
  trackingNo: string;
  receiverName: string;
  zoneId: string;
  area: string | null;
  queuedAt: string;
  releaseAt: string;
  attemptsMade: number;
  state: 'waiting' | 'delayed';
}

@Injectable()
export class QueuesService implements OnModuleDestroy {
  private readonly logger = new Logger(QueuesService.name);
  private readonly intakeConnection: Redis;
  private readonly scheduleConnection: Redis;
  private readonly attachmentConnection: Redis;

  // CONCEPT: Message queue - API producers only. Consumers live in the worker entrypoint.
  private readonly intakeQueue: Queue<IntakeJobData>;
  private readonly scheduleQueue: Queue<ScheduleJobData>;
  private readonly attachmentQueue: Queue<AttachmentJobData>;

  constructor(redis: RedisService) {
    this.intakeConnection = redis.createBullConnection();
    this.scheduleConnection = redis.createBullConnection();
    this.attachmentConnection = redis.createBullConnection();

    this.intakeQueue = new Queue<IntakeJobData>(QUEUE_INTAKE, {
      connection: this.intakeConnection,
    });
    this.scheduleQueue = new Queue<ScheduleJobData>(QUEUE_SCHEDULE, {
      connection: this.scheduleConnection,
    });
    this.attachmentQueue = new Queue<AttachmentJobData>(QUEUE_ATTACHMENT, {
      connection: this.attachmentConnection,
    });

    const logQueueError = (queue: string) => (error: unknown) => {
      logErrorEvent(this.logger, 'Queue', 'queue.error', 'QUEUE_ERROR', {
        queue,
        reason: reasonOf(error),
      });
    };
    this.intakeQueue.on('error', logQueueError(QUEUE_INTAKE));
    this.scheduleQueue.on('error', logQueueError(QUEUE_SCHEDULE));
    this.attachmentQueue.on('error', logQueueError(QUEUE_ATTACHMENT));
  }

  async enqueueIntake(
    jobs: IntakeJobData[],
    releaseAt: Date,
  ): Promise<void> {
    const delay = Math.max(0, releaseAt.getTime() - Date.now());
    try {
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
    } catch (error) {
      logEvent(this.logger, 'Queue', 'intake.enqueue.failed', 'QUEUE_INTAKE_ENQUEUE_FAILED', {
        jobs: jobs.length,
        reason: reasonOf(error),
      });
      throw error;
    }

    logEvent(this.logger, 'Queue', 'intake.enqueued', 'QUEUE_INTAKE_ADDED', {
      jobs: jobs.length,
      queue: QUEUE_INTAKE,
      releaseAt: releaseAt.toISOString(),
      delayMs: delay,
    });
  }

  async enqueueAttachment(attachmentId: string, parcelId: string): Promise<void> {
    try {
      await this.attachmentQueue.add(
        JOB_ATTACHMENT_FINALIZE,
        { attachmentId, parcelId },
        {
          jobId: attachmentJobId(attachmentId),
          attempts: 3,
          backoff: { type: 'exponential', delay: 2000 },
          removeOnComplete: true,
          removeOnFail: false,
        },
      );
    } catch (error) {
      logEvent(this.logger, 'Queue', 'attachment.enqueue.failed', 'QUEUE_ATTACHMENT_ENQUEUE_FAILED', {
        attachmentId,
        parcelId,
        reason: reasonOf(error),
      });
      throw error;
    }

    logEvent(this.logger, 'Queue', 'attachment.enqueued', 'QUEUE_ATTACHMENT_ADDED', {
      queue: QUEUE_ATTACHMENT,
      attachmentId,
      parcelId,
    });
  }

  /** CONCEPT: Scheduler - fixed job id, fires once if the parcel is still uncollected. */
  async schedulePickupTimeout(parcelId: string): Promise<void> {
    const hours = envNumber('PICKUP_TIMEOUT_HOURS', 48);
    const delay = Math.max(0, hoursFromNow(hours).getTime() - Date.now());
    await this.scheduleQueue.add(
      JOB_AUTO_CANCEL,
      { parcelId },
      {
        jobId: autoCancelJobId(parcelId),
        delay,
        removeOnComplete: true,
        removeOnFail: true,
      },
    );
    logEvent(this.logger, 'Queue', 'scheduler.added', 'QUEUE_SCHEDULE_ADDED', {
      queue: QUEUE_SCHEDULE,
      job: JOB_AUTO_CANCEL,
      parcelId,
      delayMs: delay,
    });
  }

  /** CONCEPT: Scheduler - the retry attempt runs at 10:00 local time the next day. */
  async scheduleRetryDelivery(parcelId: string): Promise<void> {
    const releaseAt = nextLocalTenAm();
    const delay = Math.max(0, releaseAt.getTime() - Date.now());
    await this.scheduleQueue.add(
      JOB_RETRY_DELIVERY,
      { parcelId },
      {
        jobId: retryDeliveryJobId(parcelId),
        delay,
        removeOnComplete: true,
        removeOnFail: true,
      },
    );
    logEvent(this.logger, 'Queue', 'scheduler.added', 'QUEUE_SCHEDULE_ADDED', {
      queue: QUEUE_SCHEDULE,
      job: JOB_RETRY_DELIVERY,
      parcelId,
      delayMs: delay,
      releaseAt: releaseAt.toISOString(),
    });
  }

  /** Rider offer expires unless accepted or declined first. */
  async scheduleRiderResponse(parcelId: string): Promise<void> {
    const minutes = envNumber('RIDER_RESPONSE_MINUTES', 15);
    const delay = minutes * 60 * 1000;
    await this.scheduleQueue.remove(riderResponseJobId(parcelId));
    await this.scheduleQueue.add(
      JOB_RIDER_RESPONSE,
      { parcelId },
      {
        jobId: riderResponseJobId(parcelId),
        delay,
        removeOnComplete: true,
        removeOnFail: true,
      },
    );
    logEvent(this.logger, 'Queue', 'rider.response.scheduled', 'QUEUE_RIDER_RESPONSE_ADDED', {
      queue: QUEUE_SCHEDULE,
      job: JOB_RIDER_RESPONSE,
      parcelId,
      delayMs: delay,
    });
  }

  async cancelRiderResponse(parcelId: string): Promise<void> {
    try {
      await this.scheduleQueue.remove(riderResponseJobId(parcelId));
      logEvent(this.logger, 'Queue', 'rider.response.cancelled', 'QUEUE_RIDER_RESPONSE_CANCELLED', {
        parcelId,
      });
    } catch (error) {
      logEvent(this.logger, 'Queue', 'rider.response.cancel.failed', 'QUEUE_RIDER_RESPONSE_CANCEL_FAILED', {
        parcelId,
        reason: reasonOf(error),
      });
    }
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

  /** CONCEPT: Queue introspection - admin sees intake jobs before they become parcels. */
  async getQueuedIntakeJobs(): Promise<QueuedIntakeJob[]> {
    const [waiting, delayed] = await Promise.all([
      this.intakeQueue.getWaiting(0, 100),
      this.intakeQueue.getDelayed(0, 100),
    ]);

    const mapJob = (
      job: (typeof waiting)[number],
      state: 'waiting' | 'delayed',
    ): QueuedIntakeJob => {
      const data = (job.data ?? {}) as Partial<IntakeJobData>;
      const delayMs = Number(job.opts.delay ?? 0);
      return {
        id: job.id ?? '',
        trackingNo: data.trackingNo ?? '',
        receiverName: data.receiverName ?? '',
        zoneId: data.zoneId ?? '',
        area: data.area ?? null,
        queuedAt: new Date(job.timestamp).toISOString(),
        releaseAt: new Date(job.timestamp + delayMs).toISOString(),
        attemptsMade: job.attemptsMade,
        state,
      };
    };

    return [
      ...waiting.map((job) => mapJob(job, 'waiting')),
      ...delayed.map((job) => mapJob(job, 'delayed')),
    ].sort((a, b) => a.releaseAt.localeCompare(b.releaseAt));
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([
      this.intakeQueue.close(),
      this.scheduleQueue.close(),
      this.attachmentQueue.close(),
    ]);
    this.intakeConnection.disconnect();
    this.scheduleConnection.disconnect();
    this.attachmentConnection.disconnect();
  }
}
