import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { and, asc, desc, eq, inArray, notInArray } from 'drizzle-orm';

import {
  FINAL_STATUSES,
  type AuthUser,
  type FailureReason,
  type ParcelStatus,
} from '../common/domain';
import { localYYMMDD, nextIntakeBoundary } from '../common/time';
import { db } from '../db/client';
import { parcelEvents, parcels, users, zones, type Parcel } from '../db/schema';
import { can, scopeFor, type RiderCandidate } from '../policy/parcel-policy';
import { QueuesService } from '../queues/queues.service';
import { envNumber, type IntakeJobData } from '../queues/queue.constants';
import { ParcelStatusService } from './parcel-status.service';
import type { BulkParcelRowDto } from './dto/parcels.dto';

const TRACKING_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function randomTrackingChars(length = 5): string {
  let result = '';
  for (let index = 0; index < length; index += 1) {
    result += TRACKING_ALPHABET[randomInt(TRACKING_ALPHABET.length)];
  }
  return result;
}

@Injectable()
export class ParcelsService {
  constructor(
    private readonly statusService: ParcelStatusService,
    private readonly queues: QueuesService,
  ) {}

  async createBulk(user: AuthUser, rows: BulkParcelRowDto[]) {
    const zoneIds = [...new Set(rows.map((row) => row.zoneId))];
    const knownZones = await db
      .select({ id: zones.id })
      .from(zones)
      .where(inArray(zones.id, zoneIds));
    const known = new Set(knownZones.map((zone) => zone.id));
    const missing = zoneIds.filter((zoneId) => !known.has(zoneId));
    if (missing.length > 0) {
      throw new BadRequestException(`Unknown zoneId(s): ${missing.join(', ')}`);
    }

    const releaseAt = nextIntakeBoundary(
      new Date(),
      envNumber('INTAKE_WINDOW_MINUTES', 10),
    );
    const dateStamp = localYYMMDD();
    const used = new Set<string>();

    const jobs: IntakeJobData[] = rows.map((row) => {
      let trackingNo = '';
      do {
        trackingNo = `CL-${dateStamp}-${randomTrackingChars()}`;
      } while (used.has(trackingNo));
      used.add(trackingNo);

      const paymentType = row.paymentType ?? 'COD';
      return {
        trackingNo,
        merchantId: user.id,
        zoneId: row.zoneId,
        receiverName: row.receiverName.trim(),
        receiverPhone: row.receiverPhone.trim(),
        receiverAddress: row.receiverAddress.trim(),
        // PREPAID parcels never collect cash on delivery.
        codAmount: paymentType === 'PREPAID' ? 0 : row.codAmount,
        paymentType,
      };
    });

    // CONCEPT: Message queue - the API only enqueues; the worker owns parcel writes.
    await this.queues.enqueueIntake(jobs, releaseAt);

    return { queued: jobs.length, releaseAt: releaseAt.toISOString() };
  }

  list(user: AuthUser) {
    const scope = scopeFor(user);
    const query = db.select().from(parcels);
    return (scope ? query.where(scope) : query).orderBy(desc(parcels.createdAt));
  }

  async findOne(user: AuthUser, id: string): Promise<Parcel> {
    return this.findReadable(user, id);
  }

  async events(user: AuthUser, id: string) {
    await this.findReadable(user, id);
    return db
      .select({
        id: parcelEvents.id,
        status: parcelEvents.status,
        actorId: parcelEvents.actorId,
        note: parcelEvents.note,
        reasonCode: parcelEvents.reasonCode,
        createdAt: parcelEvents.createdAt,
      })
      .from(parcelEvents)
      .where(eq(parcelEvents.parcelId, id))
      .orderBy(asc(parcelEvents.createdAt), asc(parcelEvents.id));
  }

  async updateReceiver(
    user: AuthUser,
    id: string,
    input: {
      receiverName?: string;
      receiverPhone?: string;
      receiverAddress?: string;
    },
  ) {
    const parcel = await this.findReadable(user, id);
    if (!can(user, { kind: 'editReceiver' }, parcel)) {
      throw new ForbiddenException(
        'Receiver details can only be changed by the merchant while PENDING',
      );
    }

    const values: Partial<typeof parcels.$inferInsert> = { updatedAt: new Date() };
    if (input.receiverName !== undefined) values.receiverName = input.receiverName.trim();
    if (input.receiverPhone !== undefined) values.receiverPhone = input.receiverPhone.trim();
    if (input.receiverAddress !== undefined) {
      values.receiverAddress = input.receiverAddress.trim();
    }

    const [updated] = await db
      .update(parcels)
      .set(values)
      .where(and(eq(parcels.id, id), eq(parcels.status, 'PENDING')))
      .returning();
    if (!updated) throw new ConflictException('Parcel is no longer pending');
    return updated;
  }

  async cancel(user: AuthUser, id: string) {
    const parcel = await this.findReadable(user, id);
    if (!can(user, { kind: 'cancel' }, parcel)) {
      throw new ForbiddenException('Only pending parcels owned by the merchant can be cancelled');
    }

    const updated = await this.statusService.changeStatus(id, 'CANCELLED', {
      source: 'merchant',
      actorId: user.id,
      note: 'Cancelled by merchant',
      expectedStatus: 'PENDING',
    });
    if (!updated) throw new ConflictException('Parcel is no longer pending');
    return updated;
  }

  async approve(user: AuthUser, id: string) {
    const parcel = await this.findReadable(user, id);
    if (!can(user, { kind: 'approve' }, parcel)) {
      throw new ForbiddenException('Only pending parcels can be approved by dispatch');
    }

    const updated = await this.statusService.changeStatus(id, 'APPROVED', {
      source: 'admin',
      actorId: user.id,
      note: 'Approved by dispatch',
      expectedStatus: 'PENDING',
    });
    if (!updated) throw new ConflictException('Parcel is no longer pending');
    return updated;
  }

  async assign(user: AuthUser, id: string, riderId: string) {
    const parcel = await this.findReadable(user, id);

    const [rider] = await db
      .select({ id: users.id, role: users.role, zoneId: users.zoneId })
      .from(users)
      .where(eq(users.id, riderId))
      .limit(1);

    if (!rider) throw new NotFoundException('Rider not found');
    if (rider.role !== 'RIDER') {
      throw new BadRequestException('Assigned user is not a rider');
    }

    const candidate: RiderCandidate = {
      id: rider.id,
      role: rider.role,
      zoneId: rider.zoneId,
    };
    if (!can(user, { kind: 'assign', rider: candidate }, parcel)) {
      throw new ForbiddenException(
        'Riders can only be assigned to non-final parcels in their own zone',
      );
    }

    const [updated] = await db
      .update(parcels)
      .set({ riderId: rider.id, updatedAt: new Date() })
      .where(
        and(
          eq(parcels.id, id),
          notInArray(parcels.status, [...FINAL_STATUSES]),
        ),
      )
      .returning();
    if (!updated) throw new ConflictException('Parcel is already final');
    return updated;
  }

  async changeStatus(
    user: AuthUser,
    id: string,
    target: ParcelStatus,
    note?: string,
    reasonCode?: FailureReason,
  ) {
    const parcel = await this.findReadable(user, id);
    if (!can(user, { kind: 'changeStatus', target }, parcel)) {
      throw new ForbiddenException('That status change is not allowed for this parcel');
    }

    const updated = await this.statusService.changeStatus(id, target, {
      source: 'rider',
      actorId: user.id,
      note: note ?? null,
      reasonCode: reasonCode ?? null,
      expectedStatus: parcel.status,
    });
    if (!updated) throw new ConflictException('Parcel status changed; refresh and try again');
    return updated;
  }

  private async findReadable(user: AuthUser, id: string): Promise<Parcel> {
    const scope = scopeFor(user);
    const where = scope ? and(eq(parcels.id, id), scope) : eq(parcels.id, id);
    const [parcel] = await db.select().from(parcels).where(where).limit(1);

    // IDs outside the caller's scope are deliberately indistinguishable from missing rows.
    if (!parcel || !can(user, { kind: 'read' }, parcel)) {
      throw new NotFoundException('Parcel not found');
    }
    return parcel;
  }
}
