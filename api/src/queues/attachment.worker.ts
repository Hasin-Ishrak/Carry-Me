import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Worker } from 'bullmq';
import type Redis from 'ioredis';

import { AttachmentsService } from '../attachments/attachments.service';
import { logErrorEvent, logEvent, logWarnEvent, reasonOf } from '../common/log';
import { RedisService } from '../redis/redis.service';
import {
  JOB_ATTACHMENT_FINALIZE,
  QUEUE_ATTACHMENT,
  type AttachmentJobData,
} from './queue.constants';

@Injectable()
export class AttachmentWorker implements OnModuleDestroy {
  private readonly logger = new Logger(AttachmentWorker.name);
  private readonly connection: Redis;
  private readonly worker: Worker<AttachmentJobData>;

  constructor(
    private readonly attachments: AttachmentsService,
    redis: RedisService,
  ) {
    this.connection = redis.createBullConnection();

    // CONCEPT: Queue - the API already streamed bytes to Cloudinary; this worker
    // owns persistence confirmation, retries, and failure visibility.
    this.worker = new Worker<AttachmentJobData>(
      QUEUE_ATTACHMENT,
      async (job) => {
        logEvent(this.logger, 'Queue', 'attachment.started', 'QUEUE_ATTACHMENT_STARTED', {
          jobId: job.id ?? '',
          attachmentId: job.data.attachmentId,
          attempt: job.attemptsMade + 1,
        });

        await this.attachments.markReady(job.data.attachmentId);
      },
      {
        connection: this.connection,
        concurrency: 5,
      },
    );

    this.worker.on('active', (job) => {
      logEvent(this.logger, 'Queue', 'attachment.active', 'QUEUE_ATTACHMENT_ACTIVE', {
        jobId: job.id ?? '',
        job: job.name,
        attachmentId: job.data.attachmentId,
        parcelId: job.data.parcelId,
      });
    });

    this.worker.on('stalled', (jobId, prev) => {
      logWarnEvent(
        this.logger,
        'Queue',
        'attachment.stalled',
        'QUEUE_ATTACHMENT_STALLED',
        {
          jobId,
          prev,
          reason: 'job stalled',
        },
      );
    });

    this.worker.on('error', (error) => {
      logErrorEvent(
        this.logger,
        'Queue',
        'attachment.worker.error',
        'QUEUE_ATTACHMENT_WORKER_ERROR',
        {
          queue: QUEUE_ATTACHMENT,
          reason: reasonOf(error),
        },
      );
    });

    this.worker.on('failed', async (job, error) => {
      if (!job) return;
      const attempts = job.opts.attempts ?? 1;
      const exhausted = job.attemptsMade >= attempts;

      logErrorEvent(this.logger, 'Queue', 'attachment.failed', 'QUEUE_ATTACHMENT_JOB_FAILED', {
        jobId: job.id ?? '',
        attachmentId: job.data.attachmentId,
        attempt: job.attemptsMade,
        attempts,
        retry: !exhausted,
        reason: reasonOf(error),
      });

      if (exhausted) {
        await this.attachments.markFailed(job.data.attachmentId, reasonOf(error));
      }
    });

    this.worker.on('completed', (job) => {
      logEvent(this.logger, 'Queue', 'job.completed', 'QUEUE_ATTACHMENT_COMPLETED', {
        jobId: job.id ?? '',
        attachmentId: job.data.attachmentId,
      });
    });

    this.logger.log(`Listening on ${QUEUE_ATTACHMENT} as ${JOB_ATTACHMENT_FINALIZE}`);
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker.close();
    this.connection.disconnect();
  }
}
