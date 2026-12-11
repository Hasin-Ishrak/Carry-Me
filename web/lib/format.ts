const DATE_TIME = new Intl.DateTimeFormat(undefined, {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const DATE_ONLY = new Intl.DateTimeFormat(undefined, {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const TIME_ONLY = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const LONG_DATE = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const MONEY = new Intl.NumberFormat('en-BD', {
  style: 'currency',
  currency: 'BDT',
  currencyDisplay: 'narrowSymbol',
  maximumFractionDigits: 0,
});

export function toDate(value: string | number | null | undefined): Date | null {
  if (value === null || value === undefined || value === '') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateTime(value: string | number | null | undefined): string {
  const date = toDate(value);
  return date ? DATE_TIME.format(date) : '\u2014';
}

export function formatClock(value: string | number | null | undefined): string {
  const date = toDate(value);
  return date ? TIME_ONLY.format(date) : '\u2014';
}

export function formatDate(value: string | number | null | undefined): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number);
    return DATE_ONLY.format(new Date(year, month - 1, day, 12));
  }
  const date = toDate(value);
  return date ? DATE_ONLY.format(date) : '\u2014';
}

export function formatLongDate(value: string | number | Date | null | undefined): string {
  const date = value instanceof Date ? value : toDate(value);
  return date ? LONG_DATE.format(date) : '\u2014';
}

export function formatMoney(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '\u2014';
  const amount = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(amount)) return '\u2014';
  return MONEY.format(amount);
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return 'now';
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 60) return `${Math.max(minutes, 1)}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h`;
}

export function jobTimestamp(value: number | string | null | undefined): string | number | null {
  if (typeof value === 'number') {
    return value < 1_000_000_000_000 ? value * 1000 : value;
  }
  return value ?? null;
}

export function monthStamp(date = new Date()): string {
  return new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric' })
    .format(date)
    .toUpperCase();
}
