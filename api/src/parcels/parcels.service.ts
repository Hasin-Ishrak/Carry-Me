import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';

import {
  type AssignmentDeclineReason,
  type AuthUser,
  type FailureReason,
  type ParcelStatus,
} from '../common/domain';
import { canonicalArea, isZoneName } from '../common/areas';
import { logErrorEvent, logEvent, reasonOf } from '../common/log';
import { localYYMMDD, nextIntakeBoundary } from '../common/time';
import { AttachmentsService, type PendingUpload } from '../attachments/attachments.service';
import { db } from '../db/client';
import { parcelEvents, parcels, users, zones, type Parcel } from '../db/schema';
import { can, scopeFor, type RiderCandidate } from '../policy/parcel-policy';
import { QueuesService } from '../queues/queues.service';
import { envNumber, type IntakeJobData } from '../queues/queue.constants';
import { AdminNotificationsService } from '../redis/admin-notifications.service';
import { ParcelStatusService } from './parcel-status.service';
import type { BulkParcelRowDto } from './dto/parcels.dto';

const TRACKING_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

const DECLINE_REASON_LABELS: Record<AssignmentDeclineReason, string> = {
  TOO_MANY_PARCELS: 'Too many parcels',
  OUTSIDE_ROUTE: 'Outside my route',
  OFF_DUTY: 'Going off duty',
  OTHER: 'Other',
};

function randomTrackingChars(length = 5): string {
  let result = '';
  for (let index = 0; index < length; index += 1) {
    result += TRACKING_ALPHABET[randomInt(TRACKING_ALPHABET.length)];
  }
  return result;
}

@Injectable()
export class ParcelsService {
  private readonly logger = new Logger(ParcelsService.name);

  constructor(
    private readonly statusService: ParcelStatusService,
    private readonly queues: QueuesService,
    private readonly attachments: AttachmentsService,
    private readonly adminNotifications: AdminNotificationsService,
  ) {}

  async createBulk(
    user: AuthUser,
    rows: BulkParcelRowDto[],
    filesByRow: Map<number, PendingUpload[]> = new Map(),
  ) {
    const zoneIds = [...new Set(rows.map((row) => row.zoneId))];
    const knownZones = await db
      .select({ id: zones.id, name: zones.name })
      .from(zones)
      .where(inArray(zones.id, zoneIds));
    const zonesById = new Map(knownZones.map((zone) => [zone.id, zone.name]));
    const missing = zoneIds.filter((zoneId) => !zonesById.has(zoneId));
    if (missing.length > 0) {
      throw new BadRequestException(`Unknown zoneId(s): ${missing.join(', ')}`);
    }

    const prepared = rows.map((row, index) => {
      const zoneName = zonesById.get(row.zoneId) ?? '';
      let area: string | null = null;
      if (row.area) {
        if (!isZoneName(zoneName)) {
          throw new BadRequestException('This zone has no delivery areas yet');
        }
        area = canonicalArea(zoneName, row.area);
        if (!area) {
          throw new BadRequestException(
            `"${row.area}" is not a ${zoneName} delivery area. Pick a suggested keyword.`,
          );
        }
      }
      return { row, index, area };
    });

    // Files are uploaded before the parcel rows exist so the queue job carries
    // metadata only. A failed hand-off cleans the assets back up.
    const uploadedByRow = new Map<
      number,
      Awaited<ReturnType<AttachmentsService['uploadBatch']>>
    >();

    try {
      for (const item of prepared) {
        const files = filesByRow.get(item.index);
        if (files?.length) {
          uploadedByRow.set(
            item.index,
            await this.attachments.uploadBatch(user, files),
          );
        }
      }
    } catch (error) {
      await this.attachments.cleanupBatch([...uploadedByRow.values()].flat());
      logErrorEvent(this.logger, 'Upload', 'bulk.rejected', 'UPLOAD_BULK_REJECTED', {
        merchantId: user.id,
        reason: reasonOf(error),
      });
      throw error;
    }

    const releaseAt = nextIntakeBoundary(
      new Date(),
      envNumber('INTAKE_WINDOW_MINUTES', 10),
    );
    const dateStamp = localYYMMDD();
    const used = new Set<string>();

    const jobs: IntakeJobData[] = prepared.map(({ row, index, area }) => {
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
        area,
        // PREPAID parcels never collect cash on delivery.
        codAmount: paymentType === 'PREPAID' ? 0 : row.codAmount,
        paymentType,
        attachments: uploadedByRow.get(index) ?? [],
      };
    });

    try {
      // CONCEPT: Message queue - the API only enqueues; the worker owns parcel writes.
      await this.queues.enqueueIntake(jobs, releaseAt);
    } catch (error) {
      await this.attachments.cleanupBatch([...uploadedByRow.values()].flat());
      throw error;
    }

    logEvent(this.logger, 'Parcels', 'bulk.queued', 'PARCELS_QUEUED', {
      merchantId: user.id,
      parcels: jobs.length,
      attachments: jobs.reduce((sum, job) => sum + (job.attachments?.length ?? 0), 0),
      releaseAt: releaseAt.toISOString(),
    });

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
      area?: string;
      paymentType?: 'COD' | 'PREPAID';
      codAmount?: number;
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
    if (input.area !== undefined) {
      values.area = await this.resolveArea(parcel.zoneId, input.area);
    }
    if (input.paymentType !== undefined) {
      values.paymentType = input.paymentType;
      if (input.paymentType === 'PREPAID') values.codAmount = 0;
    }
    if (input.codAmount !== undefined && input.paymentType !== 'PREPAID') {
      if (input.paymentType === undefined && parcel.paymentType === 'PREPAID') {
        throw new BadRequestException('Prepaid parcels never collect cash on delivery');
      }
      values.codAmount = input.codAmount;
    }

    const [updated] = await db
      .update(parcels)
      .set(values)
      .where(and(eq(parcels.id, id), eq(parcels.status, 'PENDING')))
      .returning();
    if (!updated) throw new ConflictException('Parcel is no longer pending');

    logEvent(this.logger, 'Parcels', 'parcel.edited', 'PARCEL_EDITED', {
      parcelId: id,
      merchantId: user.id,
      fields: Object.keys(values).filter((key) => key !== 'updatedAt').join(','),
    });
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
      .select({ id: users.id, name: users.name, role: users.role, zoneId: users.zoneId })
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
        'Only dispatch can assign an approved parcel to a rider',
      );
    }

    // CONCEPT: ABAC - dispatch may cross zones after confirming the warning.
    const crossZone = rider.zoneId !== null && rider.zoneId !== parcel.zoneId;
    const zoneNote = crossZone ? ' (cross-zone, confirmed by dispatch)' : '';
    let updated: Parcel | null = null;

    if (parcel.status === 'APPROVED') {
      updated = await this.statusService.changeStatus(id, 'ASSIGNED', {
        source: 'admin',
        actorId: user.id,
        note: `Assignment offered to ${rider.name}${zoneNote}`,
        expectedStatus: 'APPROVED',
        riderId: rider.id,
      });
    } else if (parcel.status === 'ASSIGNED') {
      const [row] = await db
        .update(parcels)
        .set({ riderId: rider.id, updatedAt: new Date() })
        .where(and(eq(parcels.id, id), eq(parcels.status, 'ASSIGNED')))
        .returning();
      if (row) {
        await db.insert(parcelEvents).values({
          parcelId: id,
          status: 'ASSIGNED',
          actorId: user.id,
          note: `Assignment re-offered to ${rider.name}${zoneNote}`,
        });
      }
      updated = row ?? null;
    }

    if (!updated) throw new ConflictException('Parcel is no longer awaiting a rider');

    await this.queues.scheduleRiderResponse(updated.id);

    logEvent(this.logger, 'Assignments', 'offer.sent', 'RIDER_OFFER_SENT', {
      parcelId: updated.id,
      trackingNo: updated.trackingNo,
      riderId: rider.id,
      reassigned: parcel.status === 'ASSIGNED',
      crossZone,
    });

    return updated;
  }

  async acceptAssignment(user: AuthUser, id: string) {
    const parcel = await this.findReadable(user, id);
    if (user.role !== 'RIDER' || parcel.riderId !== user.id) {
      throw new ForbiddenException('Only the offered rider can accept this assignment');
    }
    if (parcel.status !== 'ASSIGNED') {
      throw new ConflictException('This assignment is no longer waiting for a response');
    }

    const updated = await this.statusService.changeStatus(id, 'PICKED_UP', {
      source: 'rider',
      actorId: user.id,
      note: 'Rider accepted the assignment',
      expectedStatus: 'ASSIGNED',
    });
    if (!updated) throw new ConflictException('This assignment already changed');

    await this.queues.cancelRiderResponse(id);
    logEvent(this.logger, 'Assignments', 'offer.accepted', 'RIDER_OFFER_ACCEPTED', {
      parcelId: id,
      trackingNo: parcel.trackingNo,
      riderId: user.id,
    });
    return updated;
  }

  async declineAssignment(
    user: AuthUser,
    id: string,
    reason: AssignmentDeclineReason,
    note?: string,
  ) {
    const parcel = await this.findReadable(user, id);
    if (user.role !== 'RIDER' || parcel.riderId !== user.id) {
      throw new ForbiddenException('Only the offered rider can decline this assignment');
    }
    if (parcel.status !== 'ASSIGNED') {
      throw new ConflictException('This assignment is no longer waiting for a response');
    }

    const reasonLabel = DECLINE_REASON_LABELS[reason] ?? 'Other';
    const updated = await this.statusService.changeStatus(id, 'APPROVED', {
      source: 'rider',
      actorId: user.id,
      note: `Rider declined: ${reasonLabel}${note?.trim() ? ` — ${note.trim()}` : ''}`,
      expectedStatus: 'ASSIGNED',
      riderId: null,
    });
    if (!updated) throw new ConflictException('This assignment already changed');

    await this.queues.cancelRiderResponse(id);
    await this.adminNotifications.addRiderDecline({
      id: `${id}:${Date.now()}`,
      parcelId: id,
      trackingNo: parcel.trackingNo,
      riderId: user.id,
      riderName: user.name,
      reason: reasonLabel,
      note: note?.trim() || null,
      createdAt: new Date().toISOString(),
    });

    logEvent(this.logger, 'Assignments', 'offer.declined', 'RIDER_OFFER_DECLINED', {
      parcelId: id,
      trackingNo: parcel.trackingNo,
      riderId: user.id,
      reason: reasonLabel,
    });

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

  private async resolveArea(zoneId: string, area: string): Promise<string | null> {
    if (!area.trim()) return null;
    const [zone] = await db
      .select({ name: zones.name })
      .from(zones)
      .where(eq(zones.id, zoneId))
      .limit(1);
    if (!zone || !isZoneName(zone.name)) {
      throw new BadRequestException('This zone has no delivery areas yet');
    }
    const canonical = canonicalArea(zone.name, area);
    if (!canonical) {
      throw new BadRequestException(
        `"${area}" is not a ${zone.name} delivery area. Pick a suggested keyword.`,
      );
    }
    return canonical;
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
