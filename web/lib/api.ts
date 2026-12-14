import { clearSession, getToken } from './auth';
import type {
  AssignmentDeclineReason,
  AuthUser,
  BulkParcelInput,
  BulkParcelResponse,
  DailyReport,
  ExportQuota,
  ExportReservation,
  FailureReasonCode,
  FailedIntakeJob,
  LoginResponse,
  MerchantAnalytics,
  Parcel,
  ParcelAttachment,
  ParcelEvent,
  ParcelStatus,
  QueuedIntakeJob,
  RiderDeclineNotice,
  RiderEarnings,
  TrackInfo,
  UpdateParcelInput,
  UpdateProfileInput,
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
    // FormData must keep the browser-generated multipart boundary.
    if (!(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');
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

  me() {
    return request<User>('/users/me');
  },

  updateMe(input: UpdateProfileInput) {
    return request<User>('/users/me', {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  changePassword(currentPassword: string, newPassword: string) {
    return request<{ updated: boolean }>('/users/me/password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  },

  uploadAvatar(file: File) {
    const body = new FormData();
    body.append('avatar', file);
    return request<User>('/users/me/avatar', { method: 'POST', body });
  },

  listAttachments(parcelId: string) {
    return request<ParcelAttachment[]>(
      `/parcels/${encodeURIComponent(parcelId)}/attachments`,
    );
  },

  uploadAttachment(parcelId: string, kind: 'INVOICE' | 'NOTE', file: File) {
    const body = new FormData();
    body.append('kind', kind);
    body.append('file', file);
    return request<ParcelAttachment>(
      `/parcels/${encodeURIComponent(parcelId)}/attachments`,
      { method: 'POST', body },
    );
  },

  deleteAttachment(parcelId: string, attachmentId: string) {
    return request<{ removed: boolean }>(
      `/parcels/${encodeURIComponent(parcelId)}/attachments/${encodeURIComponent(attachmentId)}`,
      { method: 'DELETE' },
    );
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

  createBulkParcels(
    parcels: BulkParcelInput[],
    filesByRow?: Map<number, { kind: 'INVOICE' | 'NOTE'; file: File }[]>,
  ) {
    const hasFiles = filesByRow && [...filesByRow.values()].some((files) => files.length > 0);
    if (!hasFiles) {
      return request<BulkParcelResponse>('/parcels/bulk', {
        method: 'POST',
        body: JSON.stringify({ parcels }),
      });
    }

    const body = new FormData();
    body.append('parcels', JSON.stringify(parcels));
    for (const [index, files] of filesByRow ?? []) {
      for (const item of files) {
        body.append(`row-${index}-${item.kind}`, item.file);
      }
    }
    return request<BulkParcelResponse>('/parcels/bulk', { method: 'POST', body });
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

  acceptParcel(id: string) {
    return request<Parcel>(`/parcels/${encodeURIComponent(id)}/accept`, {
      method: 'POST',
    });
  },

  declineParcel(id: string, reason: AssignmentDeclineReason, note?: string) {
    return request<Parcel>(`/parcels/${encodeURIComponent(id)}/decline`, {
      method: 'POST',
      body: JSON.stringify({ reason, ...(note?.trim() ? { note: note.trim() } : {}) }),
    });
  },

  listRiderDeclines() {
    return request<RiderDeclineNotice[]>('/admin/rider-declines');
  },

  clearRiderDeclines() {
    return request<{ cleared: boolean }>('/admin/rider-declines', {
      method: 'DELETE',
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

  analytics(days = 30) {
    return request<MerchantAnalytics>(`/reports/analytics?days=${days}`);
  },

  riderEarnings(days = 30) {
    return request<RiderEarnings>(`/reports/rider-earnings?days=${days}`);
  },

  exportQuota() {
    return request<ExportQuota>('/reports/export-quota');
  },

  reserveExport() {
    return request<ExportReservation>('/reports/export-quota', { method: 'POST' });
  },

  releaseExport(id: string) {
    return request<ExportQuota & { released: boolean }>(
      `/reports/export-quota/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    );
  },

  listFailedIntake() {
    return request<FailedIntakeJob[]>('/admin/intake/failed');
  },

  listQueuedIntake() {
    return request<QueuedIntakeJob[]>('/admin/intake/queued');
  },

  track(trackingNo: string) {
    return request<TrackInfo>(`/track/${encodeURIComponent(trackingNo)}`, {
      auth: false,
    });
  },
};

export type { User };
