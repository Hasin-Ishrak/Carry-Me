export type Role = 'ADMIN' | 'MERCHANT' | 'RIDER';

export type ParcelStatus =
  | 'PENDING'
  | 'PICKED_UP'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'FAILED'
  | 'RETURNED'
  | 'CANCELLED';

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
  attempts?: number;
  isDelayed?: boolean;
  createdAt: string;
  updatedAt?: string | null;
  releaseAt?: string | null;
}

export interface ParcelEvent {
  id?: string;
  status: ParcelStatus;
  note?: string | null;
  createdAt: string;
}

export interface BulkParcelInput {
  zoneId: string;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  codAmount: number;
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
  date: string;
  delivered: number;
  failed: number;
  codCollected: number | string;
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
  note?: string | null;
  createdAt: string;
}

export interface TrackInfo {
  trackingNo: string;
  status: ParcelStatus;
  events: TrackEvent[];
}
