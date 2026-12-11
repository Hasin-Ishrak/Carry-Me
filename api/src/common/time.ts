/**
 * Native Intl-based time helpers. No date library.
 * All helpers default to the configured TZ (Asia/Dhaka in local development).
 */

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export function getTimeZone(): string {
  return process.env.TZ || 'Asia/Dhaka';
}

function zonedParts(date: Date, timeZone = getTimeZone()): ZonedParts {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts = formatter.formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((part) => part.type === type)?.value ?? '0');

  return {
    year: value('year'),
    month: value('month'),
    day: value('day'),
    hour: value('hour'),
    minute: value('minute'),
    second: value('second'),
  };
}

function timeZoneOffsetMs(date: Date, timeZone = getTimeZone()): number {
  const parts = zonedParts(date, timeZone);
  const wallClockAsUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  const wholeSecond = Math.floor(date.getTime() / 1000) * 1000;
  return wallClockAsUtc - wholeSecond;
}

function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone = getTimeZone(),
): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute, 0);
  const firstOffset = timeZoneOffsetMs(new Date(guess), timeZone);
  const firstPass = guess - firstOffset;
  const secondOffset = timeZoneOffsetMs(new Date(firstPass), timeZone);
  return new Date(guess - secondOffset);
}

/** Local date stamp used by the tracking number: YYMMDD. */
export function localYYMMDD(date = new Date(), timeZone = getTimeZone()): string {
  const parts = zonedParts(date, timeZone);
  const year = String(parts.year % 100).padStart(2, '0');
  const month = String(parts.month).padStart(2, '0');
  const day = String(parts.day).padStart(2, '0');
  return `${year}${month}${day}`;
}

/** Local calendar date as YYYY-MM-DD. */
export function localDateString(date = new Date(), timeZone = getTimeZone()): string {
  const parts = zonedParts(date, timeZone);
  const month = String(parts.month).padStart(2, '0');
  const day = String(parts.day).padStart(2, '0');
  return `${parts.year}-${month}-${day}`;
}

/** Next local 10:00, always tomorrow in the configured timezone. */
export function nextLocalTenAm(from = new Date(), timeZone = getTimeZone()): Date {
  const parts = zonedParts(from, timeZone);
  const tomorrow = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1));
  return zonedTimeToUtc(
    tomorrow.getUTCFullYear(),
    tomorrow.getUTCMonth() + 1,
    tomorrow.getUTCDate(),
    10,
    0,
    timeZone,
  );
}

/** UTC instants for local midnight and the following local midnight. */
export function localDayBounds(
  date = new Date(),
  timeZone = getTimeZone(),
): { start: Date; end: Date } {
  const parts = zonedParts(date, timeZone);
  const start = zonedTimeToUtc(parts.year, parts.month, parts.day, 0, 0, timeZone);
  const nextDay = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1));
  const end = zonedTimeToUtc(
    nextDay.getUTCFullYear(),
    nextDay.getUTCMonth() + 1,
    nextDay.getUTCDate(),
    0,
    0,
    timeZone,
  );
  return { start, end };
}

/** Next N-minute boundary, strictly in the future. */
export function nextIntakeBoundary(from = new Date(), windowMinutes = 1): Date {
  const windowMs = Math.max(1, windowMinutes) * 60_000;
  const boundary = Math.ceil(from.getTime() / windowMs) * windowMs;
  return new Date(boundary > from.getTime() ? boundary : boundary + windowMs);
}

export function hoursFromNow(hours: number, from = new Date()): Date {
  return new Date(from.getTime() + hours * 60 * 60 * 1000);
}

export function hoursAgo(hours: number, from = new Date()): Date {
  return new Date(from.getTime() - hours * 60 * 60 * 1000);
}
