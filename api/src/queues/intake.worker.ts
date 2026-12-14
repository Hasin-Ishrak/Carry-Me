import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Worker } from 'bullmq';
import { eq } from 'drizzle-orm';
import type Redis from 'ioredis';

import { db } from '../db/client';
import { parcelEvents, parcels } from '../db/schema';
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
            if (existing?.status === 'PENDING' || existing?.status === 'APPROVED') {
              timeoutParcelId = existing.id;
            }
            return;
          }

          timeoutParcelId = parcel.id;

          await tx.insert(parcelEvents).values({
            parcelId: parcel.id,
            status: 'PENDING',
            actorId: null,
            note: 'Parcel created via intake',
          });
        });

        if (timeoutParcelId) {
          // CONCEPT: Scheduler - start the pickup timeout clock after creation.
          await queues.schedulePickupTimeout(timeoutParcelId);
        }
      },
      {
        connection: this.connection,
        concurrency: 5,
      },
    );

    this.worker.on('failed', (job, error) => {
      this.logger.error(
        `Intake job ${job?.id ?? 'unknown'} failed: ${error.message}`,
      );
    });

    this.logger.log(`Listening on ${QUEUE_INTAKE} as ${JOB_INTAKE}`);
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker.close();
    this.connection.disconnect();
  }
}
