import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';

import type { AttachmentKind, AuthUser } from '../common/domain';
import { logErrorEvent, logEvent, logWarnEvent, reasonOf } from '../common/log';
import { CloudinaryService, type UploadFileInput } from '../cloudinary/cloudinary.service';
import { db } from '../db/client';
import { parcelAttachments, parcels, type Parcel } from '../db/schema';
import { can, scopeFor } from '../policy/parcel-policy';
import { QueuesService } from '../queues/queues.service';
import {
  assertAttachmentSet,
  assertSingleAttachment,
  isAttachmentKind,
} from './attachment-rules';

export interface PendingUpload {
  kind: AttachmentKind;
  file: UploadFileInput;
}

export interface UploadedAttachment {
  kind: AttachmentKind;
  fileName: string;
  mimeType: string;
  bytes: number;
  secureUrl: string;
  publicId: string;
}

const attachmentColumns = {
  id: parcelAttachments.id,
  parcelId: parcelAttachments.parcelId,
  kind: parcelAttachments.kind,
  fileName: parcelAttachments.fileName,
  mimeType: parcelAttachments.mimeType,
  bytes: parcelAttachments.bytes,
  secureUrl: parcelAttachments.secureUrl,
  publicId: parcelAttachments.publicId,
  status: parcelAttachments.status,
  failureReason: parcelAttachments.failureReason,
  createdAt: parcelAttachments.createdAt,
};

@Injectable()
export class AttachmentsService {
  private readonly logger = new Logger(AttachmentsService.name);

  constructor(
    private readonly cloudinary: CloudinaryService,
    private readonly queues: QueuesService,
  ) {}

  /** Upload a batch to Cloudinary before the parcel row exists (bulk intake). */
  async uploadBatch(
    user: AuthUser,
    uploads: PendingUpload[],
  ): Promise<UploadedAttachment[]> {
    if (uploads.length === 0) return [];

    if (new Set(uploads.map((upload) => upload.kind)).size !== uploads.length) {
      throw new BadRequestException('Each parcel can hold one invoice and one note.');
    }
    assertAttachmentSet(uploads.map((upload) => upload.file));

    const folder = `carry-me/merchants/${user.id}/incoming`;
    const uploaded: UploadedAttachment[] = [];

    for (const upload of uploads) {
      try {
        const asset = await this.cloudinary.upload(upload.file, folder);
        uploaded.push({
          kind: upload.kind,
          fileName: upload.file.originalname,
          mimeType: upload.file.mimetype,
          bytes: upload.file.size,
          secureUrl: asset.secureUrl,
          publicId: asset.publicId,
        });
      } catch (error) {
        // A partially uploaded batch must not leave orphaned assets behind.
        await this.cleanupBatch(uploaded);
        throw error;
      }
    }

    return uploaded;
  }

  async cleanupBatch(uploaded: UploadedAttachment[]): Promise<void> {
    await Promise.allSettled(uploaded.map((item) => this.cloudinary.destroy(item.publicId)));
  }

  async list(user: AuthUser, parcelId: string) {
    await this.findReadableParcel(user, parcelId);
    return db
      .select(attachmentColumns)
      .from(parcelAttachments)
      .where(eq(parcelAttachments.parcelId, parcelId))
      .orderBy(asc(parcelAttachments.createdAt));
  }

  async attach(
    user: AuthUser,
    parcelId: string,
    kind: unknown,
    file: UploadFileInput,
  ) {
    if (!isAttachmentKind(kind)) {
      throw new BadRequestException('Choose whether this file is an invoice or a note.');
    }
    assertSingleAttachment(file);

    const parcel = await this.findReadableParcel(user, parcelId);
    if (parcel.merchantId !== user.id || user.role !== 'MERCHANT') {
      throw new ForbiddenException('Only the merchant who owns this parcel can attach files.');
    }
    if (parcel.status !== 'PENDING') {
      throw new ForbiddenException(
        'Files are locked after dispatch approval. Attach them while the parcel is pending.',
      );
    }

    const existing = await db
      .select({
        kind: parcelAttachments.kind,
        mimeType: parcelAttachments.mimeType,
        bytes: parcelAttachments.bytes,
      })
      .from(parcelAttachments)
      .where(eq(parcelAttachments.parcelId, parcelId));

    if (existing.some((row) => row.kind === kind)) {
      throw new ConflictException(`This parcel already has a ${kind.toLowerCase()} file.`);
    }
    assertAttachmentSet([
      ...existing.map((row) => ({
        buffer: Buffer.alloc(0),
        mimetype: row.mimeType,
        originalname: '',
        size: row.bytes,
      })),
      file,
    ]);

    const asset = await this.cloudinary.upload(
      file,
      `carry-me/merchants/${user.id}/parcels/${parcelId}`,
    );

    const [row] = await db
      .insert(parcelAttachments)
      .values({
        parcelId,
        merchantId: user.id,
        kind,
        fileName: file.originalname,
        mimeType: file.mimetype,
        bytes: asset.bytes,
        secureUrl: asset.secureUrl,
        publicId: asset.publicId,
        status: 'QUEUED',
      })
      .returning(attachmentColumns);

    logEvent(this.logger, 'Upload', 'attachment.accepted', 'UPLOAD_ATTACHMENT_QUEUED', {
      parcelId,
      attachmentId: row.id,
      kind,
      bytes: row.bytes,
    });

    try {
      await this.queues.enqueueAttachment(row.id, parcelId);
    } catch (error) {
      await db
        .update(parcelAttachments)
        .set({ status: 'FAILED', failureReason: 'Could not queue the upload' })
        .where(eq(parcelAttachments.id, row.id));
      await this.cloudinary.destroy(row.publicId);
      logErrorEvent(this.logger, 'Queue', 'attachment.enqueue.failed', 'QUEUE_ATTACHMENT_ENQUEUE_FAILED', {
        parcelId,
        attachmentId: row.id,
        reason: reasonOf(error),
      });
      throw error;
    }

    return { ...row, status: 'QUEUED' as const };
  }

  async remove(user: AuthUser, parcelId: string, attachmentId: string) {
    const parcel = await this.findReadableParcel(user, parcelId);
    if (parcel.merchantId !== user.id || user.role !== 'MERCHANT') {
      throw new ForbiddenException('Only the owning merchant can remove this file.');
    }
    if (parcel.status !== 'PENDING') {
      throw new ForbiddenException('Files are locked after dispatch approval.');
    }

    const [row] = await db
      .delete(parcelAttachments)
      .where(
        and(
          eq(parcelAttachments.id, attachmentId),
          eq(parcelAttachments.parcelId, parcelId),
        ),
      )
      .returning({ id: parcelAttachments.id, publicId: parcelAttachments.publicId });

    if (!row) throw new NotFoundException('Attachment not found');

    await this.cloudinary.destroy(row.publicId);
    logEvent(this.logger, 'Upload', 'attachment.deleted', 'UPLOAD_ATTACHMENT_DELETED', {
      parcelId,
      attachmentId: row.id,
    });
    return { removed: true };
  }

  /** Called by the attachment worker once the queue hand-off is confirmed. */
  async markReady(attachmentId: string) {
    const [row] = await db
      .update(parcelAttachments)
      .set({ status: 'READY', failureReason: null })
      .where(eq(parcelAttachments.id, attachmentId))
      .returning({ id: parcelAttachments.id, parcelId: parcelAttachments.parcelId });

    if (!row) {
      logWarnEvent(this.logger, 'Queue', 'attachment.missing', 'QUEUE_ATTACHMENT_MISSING', {
        attachmentId,
      });
      return null;
    }

    logEvent(this.logger, 'Queue', 'attachment.finalized', 'QUEUE_ATTACHMENT_FINALIZED', {
      parcelId: row.parcelId,
      attachmentId: row.id,
    });
    return row;
  }

  async markFailed(attachmentId: string, reason: string) {
    const [row] = await db
      .update(parcelAttachments)
      .set({
        status: 'FAILED',
        failureReason: reason.replace(/\s+/g, ' ').slice(0, 240),
      })
      .where(eq(parcelAttachments.id, attachmentId))
      .returning({ id: parcelAttachments.id, parcelId: parcelAttachments.parcelId });

    if (row) {
      logErrorEvent(this.logger, 'Queue', 'attachment.failed', 'QUEUE_ATTACHMENT_FAILED', {
        parcelId: row.parcelId,
        attachmentId: row.id,
        reason,
      });
    }
    return row ?? null;
  }

  private async findReadableParcel(user: AuthUser, parcelId: string): Promise<Parcel> {
    const scope = scopeFor(user);
    const where = scope ? and(eq(parcels.id, parcelId), scope) : eq(parcels.id, parcelId);
    const [parcel] = await db.select().from(parcels).where(where).limit(1);
    if (!parcel || !can(user, { kind: 'read' }, parcel)) {
      throw new NotFoundException('Parcel not found');
    }
    return parcel;
  }
}
