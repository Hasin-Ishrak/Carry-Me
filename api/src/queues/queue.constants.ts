import type { AttachmentKind, PaymentType } from '../common/domain';

export const QUEUE_INTAKE = 'parcel-intake';
export const QUEUE_SCHEDULE = 'parcel-schedule';
export const QUEUE_ATTACHMENT = 'parcel-attachment';

export const JOB_INTAKE = 'intake';
export const JOB_AUTO_CANCEL = 'auto-cancel';
export const JOB_RETRY_DELIVERY = 'retry-delivery';
export const JOB_ATTACHMENT_FINALIZE = 'attachment-finalize';
export const JOB_RIDER_RESPONSE = 'rider-response';

export interface IntakeAttachmentData {
  kind: AttachmentKind;
  fileName: string;
  mimeType: string;
  bytes: number;
  secureUrl: string;
  publicId: string;
}

export interface IntakeJobData {
  trackingNo: string;
  merchantId: string;
  zoneId: string;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  area?: string | null;
  codAmount: number;
  paymentType: PaymentType;
  attachments?: IntakeAttachmentData[];
}

export interface ScheduleJobData {
  parcelId: string;
}

export interface AttachmentJobData {
  attachmentId: string;
  parcelId: string;
}

export const intakeJobId = (trackingNo: string): string => trackingNo;

// Fixed per-parcel ids make duplicate scheduling idempotent. Hyphens avoid
// BullMQ's reserved colon syntax for custom job ids.
export const autoCancelJobId = (parcelId: string): string =>
  `auto-cancel-${parcelId}`;
export const retryDeliveryJobId = (parcelId: string): string =>
  `retry-delivery-${parcelId}`;
export const riderResponseJobId = (parcelId: string): string =>
  `rider-response-${parcelId}`;
export const attachmentJobId = (attachmentId: string): string =>
  `attachment-${attachmentId}`;

export function envNumber(name: string, fallback: number): number {
  const parsed = Number(process.env[name]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
