import { DEFAULT_REPORT_RANGE_DAYS, MAX_REPORT_RANGE_DAYS } from './reporting.constants';

export type DateRangeErrorCode = 'INVALID_DATE' | 'INVALID_DATE_RANGE' | 'DATE_RANGE_TOO_LARGE';

export class DateRangeError extends Error {
  constructor(
    readonly code: DateRangeErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'DateRangeError';
  }
}

export interface DateRange {
  /** Inclusive lower bound (UTC). */
  start: Date;
  /** Inclusive upper bound (UTC). */
  end: Date;
}

export interface DateRangeOptions {
  now?: Date;
  defaultDays?: number;
  maxDays?: number;
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Parse an ISO-8601 date or date-time boundary.
 *
 * Date-only values are interpreted in UTC. A date-only start becomes
 * 00:00:00.000Z and a date-only end becomes 23:59:59.999Z so that an
 * inclusive date filter covers the whole calendar day for every client,
 * independent of the caller's local timezone.
 */
export function parseDateBoundary(value: string, edge: 'start' | 'end'): Date {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new DateRangeError('INVALID_DATE', 'Date filter values must not be empty.');
  }

  const parsed = DATE_ONLY.test(trimmed)
    ? new Date(`${trimmed}T${edge === 'start' ? '00:00:00.000' : '23:59:59.999'}Z`)
    : new Date(trimmed);

  if (Number.isNaN(parsed.getTime())) {
    throw new DateRangeError(
      'INVALID_DATE',
      'Date filters must be valid ISO-8601 dates or date-times.',
    );
  }

  return parsed;
}

/**
 * Normalize optional start/end date filters into a bounded inclusive range.
 *
 * Rules:
 * - Both omitted: the last `defaultDays` days ending now.
 * - Only start: start through now.
 * - Only end: `defaultDays` before end through end.
 * - Both: validated start <= end.
 * - Ranges larger than `maxDays` are rejected rather than silently truncated.
 */
export function normalizeDateRange(
  startRaw: string | undefined,
  endRaw: string | undefined,
  options: DateRangeOptions = {},
): DateRange {
  const now = options.now ?? new Date();
  const defaultDays = options.defaultDays ?? DEFAULT_REPORT_RANGE_DAYS;
  const maxDays = options.maxDays ?? MAX_REPORT_RANGE_DAYS;

  if (!Number.isInteger(defaultDays) || defaultDays < 1) {
    throw new DateRangeError('INVALID_DATE_RANGE', 'The default report range must be positive.');
  }
  if (!Number.isInteger(maxDays) || maxDays < 1) {
    throw new DateRangeError('INVALID_DATE_RANGE', 'The maximum report range must be positive.');
  }

  let start: Date;
  let end: Date;

  const hasStart = startRaw !== undefined;
  const hasEnd = endRaw !== undefined;

  if (!hasStart && !hasEnd) {
    end = now;
    start = new Date(now.getTime() - defaultDays * DAY_MS);
  } else if (hasStart && !hasEnd) {
    start = parseDateBoundary(startRaw, 'start');
    end = now;
  } else if (!hasStart && hasEnd) {
    end = parseDateBoundary(endRaw, 'end');
    start = new Date(end.getTime() - defaultDays * DAY_MS);
  } else {
    start = parseDateBoundary(startRaw as string, 'start');
    end = parseDateBoundary(endRaw as string, 'end');
  }

  if (start.getTime() > end.getTime()) {
    throw new DateRangeError(
      'INVALID_DATE_RANGE',
      'The start date must be before or equal to the end date.',
    );
  }

  if (end.getTime() - start.getTime() > maxDays * DAY_MS) {
    throw new DateRangeError(
      'DATE_RANGE_TOO_LARGE',
      `The requested date range exceeds the maximum of ${maxDays} days.`,
    );
  }

  return { start, end };
}
