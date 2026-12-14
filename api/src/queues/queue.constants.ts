import type { PaymentType } from '../common/domain';

export const QUEUE_INTAKE = 'parcel-intake';
export const QUEUE_SCHEDULE = 'parcel-schedule';

export const JOB_INTAKE = 'intake';
export const JOB_AUTO_CANCEL = 'auto-cancel';
export const JOB_RETRY_DELIVERY = 'retry-delivery';

export interface IntakeJobData {
  trackingNo: string;
  merchantId: string;
  zoneId: string;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  codAmount: number;
  paymentType: PaymentType;
}

export interface ScheduleJobData {
  parcelId: string;
}

export const intakeJobId = (trackingNo: string): string => trackingNo;

// Fixed per-parcel ids make duplicate scheduling idempotent. Hyphens avoid
// BullMQ's reserved colon syntax for custom job ids.
export const autoCancelJobId = (parcelId: string): string =>
  `auto-cancel-${parcelId}`;
export const retryDeliveryJobId = (parcelId: string): string =>
  `retry-delivery-${parcelId}`;

export function envNumber(name: string, fallback: number): number {
  const parsed = Number(process.env[name]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
