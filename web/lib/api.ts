import { clearSession, getToken } from './auth';
import type {
  AuthUser,
  BulkParcelInput,
  BulkParcelResponse,
  DailyReport,
  FailureReasonCode,
  FailedIntakeJob,
  LoginResponse,
  Parcel,
  ParcelEvent,
  ParcelStatus,
  TrackInfo,
  UpdateParcelInput,
  User,
  Zone,
} from './types';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? 'http://localhost:3001';

export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

interface RequestOptions extends RequestInit {
  /** Set false for public endpoints (tracking, login). */
  auth?: boolean;
}

function extractMessage(body: unknown, status: number): string {
  if (typeof body === 'string' && body.trim()) {
    const text = body.trim();
    // A plain-text proxy response is more useful than a generic status line.
    if (text.length <= 240) return text;
  }

  if (body && typeof body === 'object') {
    const record = body as Record<string, unknown>;
    const raw = record.message ?? record.error ?? record.detail;
    if (Array.isArray(raw)) {
      const parts = raw.map((item) => String(item)).filter(Boolean);
      if (parts.length) return parts.join('. ');
    }
    if (typeof raw === 'string' && raw.trim()) return raw.trim();
  }

  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 403) return 'You do not have permission to do that.';
  if (status === 404) return 'That record could not be found.';
  if (status === 409) {
    return 'This record changed while you were working. Refresh and try again.';
  }
  if (status === 429) {
    return 'Too many requests. Wait a minute, then try again.';
  }
  if (status >= 500) return 'The dispatch service hit a problem. Try again shortly.';
  return `Request failed (${status}).`;
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return 'Something went wrong. Try again.';
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { auth = true, ...init } = options;
  const headers = new Headers(init.headers);

  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (auth) {
    const token = getToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(
      `Cannot reach the dispatch service at ${API_BASE_URL}. Check that the API is running.`,
      0,
      null,
    );
  }

  const text = await response.text();
  let body: unknown = undefined;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && auth) {
      clearSession();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('carry-me:unauthorized'));
      }
    }
    throw new ApiError(extractMessage(body, response.status), response.status, body);
  }

  return body as T;
}

export const api = {
  login(email: string, password: string) {
    return request<LoginResponse>('/auth/login', {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ email, password }),
    });
  },

  listZones() {
    return request<Zone[]>('/zones');
  },

  listUsers() {
    return request<User[]>('/users');
  },

  listParcels() {
    return request<Parcel[]>('/parcels');
  },

  getParcel(id: string) {
    return request<Parcel>(`/parcels/${encodeURIComponent(id)}`);
  },

  getParcelEvents(id: string) {
    return request<ParcelEvent[]>(`/parcels/${encodeURIComponent(id)}/events`);
  },

  createBulkParcels(parcels: BulkParcelInput[]) {
    return request<BulkParcelResponse>('/parcels/bulk', {
      method: 'POST',
      body: JSON.stringify({ parcels }),
    });
  },

  updateParcel(id: string, input: UpdateParcelInput) {
    return request<Parcel | undefined>(`/parcels/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  cancelParcel(id: string) {
    return request<unknown>(`/parcels/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
    });
  },

  approveParcel(id: string) {
    return request<Parcel>(`/parcels/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
    });
  },

  assignParcel(id: string, riderId: string) {
    return request<unknown>(`/parcels/${encodeURIComponent(id)}/assign`, {
      method: 'POST',
      body: JSON.stringify({ riderId }),
    });
  },

  setParcelStatus(
    id: string,
    status: ParcelStatus,
    note?: string,
    reasonCode?: FailureReasonCode,
  ) {
    return request<Parcel>(`/parcels/${encodeURIComponent(id)}/status`, {
      method: 'POST',
      body: JSON.stringify({
        status,
        ...(note ? { note } : {}),
        ...(reasonCode ? { reasonCode } : {}),
      }),
    });
  },

  listDailyReports() {
    return request<DailyReport[]>('/reports/daily');
  },

  listFailedIntake() {
    return request<FailedIntakeJob[]>('/admin/intake/failed');
  },

  track(trackingNo: string) {
    return request<TrackInfo>(`/track/${encodeURIComponent(trackingNo)}`, {
      auth: false,
    });
  },
};

export type { User };
