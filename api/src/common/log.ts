import type { Logger } from '@nestjs/common';

export type LogValue = string | number | boolean | null | undefined;

const MAX_VALUE_LENGTH = 160;

/** One-line, code-tagged event so operations can grep a single token. */
export function formatEvent(
  scope: string,
  event: string,
  code: string,
  fields: Record<string, LogValue> = {},
): string {
  const parts = Object.entries(fields)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${key}=${formatValue(value as string | number | boolean)}`);

  return `[${scope}] event=${event} code=${code}${parts.length ? ` ${parts.join(' ')}` : ''}`;
}

function formatValue(value: string | number | boolean): string {
  if (typeof value !== 'string') return String(value);
  // Never let a newline or a long payload break the one-line log contract.
  const clean = value.replace(/\s+/g, ' ').trim().slice(0, MAX_VALUE_LENGTH);
  if (!clean) return '""';
  return /^[A-Za-z0-9._:@/-]+$/.test(clean) ? clean : JSON.stringify(clean);
}

export function logEvent(
  logger: Logger,
  scope: string,
  event: string,
  code: string,
  fields?: Record<string, LogValue>,
): void {
  logger.log(formatEvent(scope, event, code, fields));
}

export function logWarnEvent(
  logger: Logger,
  scope: string,
  event: string,
  code: string,
  fields?: Record<string, LogValue>,
): void {
  logger.warn(formatEvent(scope, event, code, fields));
}

export function logErrorEvent(
  logger: Logger,
  scope: string,
  event: string,
  code: string,
  fields?: Record<string, LogValue>,
): void {
  logger.error(formatEvent(scope, event, code, fields));
}

/** Error messages are logged as a reason, never as a raw stack. */
export function reasonOf(error: unknown): string {
  if (error instanceof Error) return error.message || error.name;
  return String(error);
}
