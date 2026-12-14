export type Role = 'ADMIN' | 'MERCHANT' | 'RIDER';

export type ParcelStatus =
  | 'PENDING'
  | 'APPROVED'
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
  codAmount: number | string;
  paymentType?: PaymentType;
  attempts?: number;
  isDelayed?: boolean;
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
