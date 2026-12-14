export type Role = 'ADMIN' | 'MERCHANT' | 'RIDER';

export type ParcelStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'ASSIGNED'
  | 'PICKED_UP'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'FAILED'
  | 'RETURNED'
  | 'CANCELLED';

export type PaymentType = 'COD' | 'PREPAID';

export type FailureReasonCode =
  | 'RECEIVER_UNAVAILABLE'
  | 'WRONG_ADDRESS'
  | 'REFUSED'
  | 'PAYMENT_ISSUE'
  | 'OTHER';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  zoneId?: string | null;
  zoneName?: string | null;
  phone?: string | null;
  businessName?: string | null;
  businessType?: string | null;
  businessDetails?: string | null;
  avatarUrl?: string | null;
}

export interface LoginResponse {
  accessToken: string;
  user: AuthUser;
}

export interface Zone {
  id: string;
  name: string;
}

export interface User extends AuthUser {
  createdAt?: string;
}

export interface RiderSummary {
  id: string;
  name: string;
  email?: string;
}

export interface MerchantSummary {
  id: string;
  name: string;
  email?: string;
}

export interface Parcel {
  id: string;
  trackingNo?: string;
  status: ParcelStatus;
  zoneId?: string | null;
  zone?: Zone | null;
  merchantId?: string | null;
  merchant?: MerchantSummary | null;
  riderId?: string | null;
  rider?: RiderSummary | null;
  receiverName: string;
  receiverPhone?: string | null;
  receiverAddress: string;
  area?: string | null;
  codAmount: number | string;
  paymentType?: PaymentType;
  attempts?: number;
  isDelayed?: boolean;
  offerExpiresAt?: string | null;
  createdAt: string;
  updatedAt?: string | null;
  releaseAt?: string | null;
}

export interface ParcelEvent {
  id?: string;
  status: ParcelStatus;
  reasonCode?: FailureReasonCode | null;
  note?: string | null;
  createdAt: string;
}

export interface BulkParcelInput {
  zoneId: string;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  area?: string;
  codAmount: number;
  paymentType: PaymentType;
}

export interface BulkParcelResponse {
  queued: number;
  releaseAt: string;
}

export interface UpdateParcelInput {
  receiverName?: string;
  receiverPhone?: string;
  receiverAddress?: string;
  area?: string | null;
  paymentType?: PaymentType;
  codAmount?: number;
}

export type AttachmentKind = 'INVOICE' | 'NOTE';
export type AttachmentStatus = 'QUEUED' | 'READY' | 'FAILED';

export interface ParcelAttachment {
  id: string;
  parcelId: string;
  kind: AttachmentKind;
  fileName: string;
  mimeType: string;
  bytes: number;
  secureUrl: string;
  publicId: string;
  status: AttachmentStatus;
  failureReason?: string | null;
  createdAt: string;
}

export interface UpdateProfileInput {
  name?: string;
  phone?: string;
  businessName?: string;
  businessType?: string;
  businessDetails?: string;
  avatarUrl?: string;
  zoneId?: string;
}

export interface AnalyticsPoint {
  date: string;
  orders: number;
  delivered: number;
  failed: number;
  codCollected: number;
}

export interface AnalyticsStatusSlice {
  status: ParcelStatus;
  count: number;
}

export interface AnalyticsAreaSlice {
  area: string;
  orders: number;
}

export interface AnalyticsPaymentSlice {
  paymentType: PaymentType;
  orders: number;
  amount: number;
}

export interface MerchantAnalytics {
  days: number;
  from: string;
  to: string;
  totals: {
    orders: number;
    delivered: number;
    failed: number;
    prepaid: number;
    codCollected: number;
    revenue: number;
    successRate: number;
  };
  daily: AnalyticsPoint[];
  statusMix: AnalyticsStatusSlice[];
  topAreas: AnalyticsAreaSlice[];
  paymentMix: AnalyticsPaymentSlice[];
}

export interface ExportQuota {
  limit: number;
  used: number;
  remaining: number;
  windowHours: number;
  resetsAt: string | null;
}

export interface ExportReservation extends ExportQuota {
  id: string;
  createdAt: string;
}

export type AssignmentDeclineReason =
  | 'TOO_MANY_PARCELS'
  | 'OUTSIDE_ROUTE'
  | 'OFF_DUTY'
  | 'OTHER';

export interface RiderDeclineNotice {
  id: string;
  parcelId: string;
  trackingNo: string;
  riderId: string | null;
  riderName: string;
  reason: string;
  note: string | null;
  createdAt: string;
}

export interface RiderEarningsDay {
  date: string;
  delivered: number;
  baseDeliveries: number;
  boostedDeliveries: number;
  earnings: number;
}

export interface RiderEarnings {
  days: number;
  from: string;
  to: string;
  rates: { base: number; boosted: number; threshold: number };
  totals: {
    delivered: number;
    earnings: number;
    todayDelivered: number;
    todayEarnings: number;
    todayRate: number;
    remainingToTier: number;
  };
  daily: RiderEarningsDay[];
}

export interface DailyReport {
  id: string;
  merchantId: string;
  merchantName?: string | null;
  date: string;
  totalOrders: number;
  delivered: number;
  failed: number;
  prepaidOrders?: number;
  revenue: number | string;
  codCollected: number | string;
  topZone?: string | null;
  topZoneOrders?: number;
}

export interface FailedIntakeJob {
  id: string;
  data?: {
    trackingNo?: string;
    receiverName?: string;
    [key: string]: unknown;
  } | null;
  failedReason?: string | null;
  attemptsMade?: number | null;
  timestamp?: number | string | null;
}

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

export interface TrackEvent {
  status: ParcelStatus;
  reasonCode?: FailureReasonCode | null;
  note?: string | null;
  createdAt: string;
}

export interface TrackInfo {
  trackingNo: string;
  status: ParcelStatus;
  events: TrackEvent[];
}
