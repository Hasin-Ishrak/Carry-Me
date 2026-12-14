import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Worker } from 'bullmq';
import { eq } from 'drizzle-orm';
import type Redis from 'ioredis';

import { logErrorEvent, logEvent, logWarnEvent, reasonOf } from '../common/log';
import { db } from '../db/client';
import { parcelAttachments, parcelEvents, parcels } from '../db/schema';
import { RedisService } from '../redis/redis.service';
import { QueuesService } from './queues.service';
import {
  JOB_INTAKE,
  QUEUE_INTAKE,
  type IntakeJobData,
} from './queue.constants';

@Injectable()
export class IntakeWorker implements OnModuleDestroy {
  private readonly logger = new Logger(IntakeWorker.name);
  private readonly connection: Redis;
  private readonly worker: Worker<IntakeJobData>;

  constructor(
    queues: QueuesService,
    redis: RedisService,
  ) {
    this.connection = redis.createBullConnection();

    // CONCEPT: Message queue - one consumer per intake row, at-least-once delivery.
    this.worker = new Worker<IntakeJobData>(
      QUEUE_INTAKE,
      async (job) => {
        logEvent(this.logger, 'Queue', 'intake.started', 'QUEUE_INTAKE_STARTED', {
          jobId: job.id ?? '',
          trackingNo: job.data.trackingNo,
          attempt: job.attemptsMade + 1,
        });

        let timeoutParcelId: string | null = null;
        const paymentType = job.data.paymentType ?? 'COD';
        const codAmount = paymentType === 'PREPAID' ? 0 : job.data.codAmount;

        await db.transaction(async (tx) => {
          const [parcel] = await tx
            .insert(parcels)
            .values({
              trackingNo: job.data.trackingNo,
              merchantId: job.data.merchantId,
              zoneId: job.data.zoneId,
              receiverName: job.data.receiverName,
              receiverPhone: job.data.receiverPhone,
              receiverAddress: job.data.receiverAddress,
              area: job.data.area ?? null,
              codAmount,
              paymentType,
              status: 'PENDING',
            })
            // ON CONFLICT (tracking_no) DO NOTHING keeps redeliveries idempotent.
            .onConflictDoNothing({ target: parcels.trackingNo })
            .returning({ id: parcels.id });

          if (!parcel) {
            // A redelivery still needs to repair a missing pickup-timeout job.
            const [existing] = await tx
              .select({ id: parcels.id, status: parcels.status })
              .from(parcels)
              .where(eq(parcels.trackingNo, job.data.trackingNo))
              .limit(1);
            if (!existing) return;
            if (existing.status === 'PENDING' || existing.status === 'APPROVED') {
              timeoutParcelId = existing.id;
            }
            logWarnEvent(this.logger, 'Queue', 'intake.duplicate', 'QUEUE_INTAKE_DUPLICATE', {
              trackingNo: job.data.trackingNo,
              status: existing.status,
            });
            return;
          }

          timeoutParcelId = parcel.id;

          await tx.insert(parcelEvents).values({
            parcelId: parcel.id,
            status: 'PENDING',
            actorId: null,
            note: 'Parcel created via intake',
          });

          // Attachments were already streamed to Cloudinary by the API, so the
          // job carries metadata only and the database stays the source of truth.
          const attachments = job.data.attachments ?? [];
          if (attachments.length > 0) {
            await tx
              .insert(parcelAttachments)
              .values(
                attachments.map((attachment) => ({
                  parcelId: parcel.id,
                  merchantId: job.data.merchantId,
                  kind: attachment.kind,
                  fileName: attachment.fileName,
                  mimeType: attachment.mimeType,
                  bytes: attachment.bytes,
                  secureUrl: attachment.secureUrl,
                  publicId: attachment.publicId,
                  status: 'READY' as const,
                })),
              )
              .onConflictDoNothing({ target: parcelAttachments.publicId });
          }
        });

        if (timeoutParcelId) {
          // CONCEPT: Scheduler - start the pickup timeout clock after creation.
          await queues.schedulePickupTimeout(timeoutParcelId);
        }

        logEvent(this.logger, 'Queue', 'intake.completed', 'QUEUE_INTAKE_COMPLETED', {
          jobId: job.id ?? '',
          trackingNo: job.data.trackingNo,
          parcelId: timeoutParcelId ?? 'duplicate',
          attachments: job.data.attachments?.length ?? 0,
        });
      },
      {
        connection: this.connection,
        concurrency: 5,
      },
    );

    this.worker.on('active', (job) => {
      logEvent(this.logger, 'Queue', 'intake.active', 'QUEUE_INTAKE_ACTIVE', {
        jobId: job.id ?? '',
        job: job.name,
        trackingNo: job.data.trackingNo,
        attempt: job.attemptsMade + 1,
      });
    });

    this.worker.on('stalled', (jobId, prev) => {
      logWarnEvent(this.logger, 'Queue', 'intake.stalled', 'QUEUE_INTAKE_STALLED', {
        jobId,
        prev,
        reason: 'job stalled',
      });
    });

    this.worker.on('error', (error) => {
      logErrorEvent(this.logger, 'Queue', 'intake.worker.error', 'QUEUE_INTAKE_WORKER_ERROR', {
        queue: QUEUE_INTAKE,
        reason: reasonOf(error),
      });
    });

    this.worker.on('failed', (job, error) => {
      if (!job) return;
      const attempts = job.opts.attempts ?? 1;
      logErrorEvent(this.logger, 'Queue', 'job.failed', 'QUEUE_INTAKE_JOB_FAILED', {
        jobId: job.id ?? '',
        trackingNo: job.data.trackingNo,
        attempt: job.attemptsMade,
        attempts,
        retry: job.attemptsMade < attempts,
        reason: reasonOf(error),
      });
    });

    this.worker.on('completed', (job) => {
      logEvent(this.logger, 'Queue', 'job.completed', 'QUEUE_INTAKE_JOB_COMPLETED', {
        jobId: job.id ?? '',
        trackingNo: job.data.trackingNo,
      });
    });

    this.logger.log(`Listening on ${QUEUE_INTAKE} as ${JOB_INTAKE}`);
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker.close();
    this.connection.disconnect();
  }
}
