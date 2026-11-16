import { describe, expect, it } from 'vitest';
import { DateRangeError, normalizeDateRange, parseDateBoundary } from './date-range';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('reporting date range', () => {
  const now = new Date('2026-03-15T12:00:00.000Z');

  it('defaults to the trailing 30 days when no bounds are supplied', () => {
    const range = normalizeDateRange(undefined, undefined, { now });
    expect(range.end.toISOString()).toBe('2026-03-15T12:00:00.000Z');
    expect(range.start.toISOString()).toBe('2026-02-13T12:00:00.000Z');
    expect(range.end.getTime() - range.start.getTime()).toBe(30 * DAY_MS);
  });

  it('treats a date-only end as the end of that UTC day', () => {
    const range = normalizeDateRange('2026-03-01', '2026-03-02', { now });
    expect(range.start.toISOString()).toBe('2026-03-01T00:00:00.000Z');
    expect(range.end.toISOString()).toBe('2026-03-02T23:59:59.999Z');
  });

  it('parses explicit ISO date-times unchanged', () => {
    expect(parseDateBoundary('2026-03-01T10:30:00.000Z', 'start').toISOString()).toBe(
      '2026-03-01T10:30:00.000Z',
    );
  });

  it('derives a default-length window when only an end bound is supplied', () => {
    const range = normalizeDateRange(undefined, '2026-03-02', { now });
    expect(range.end.toISOString()).toBe('2026-03-02T23:59:59.999Z');
    expect(range.start.toISOString()).toBe('2026-01-31T23:59:59.999Z');
  });

  it('uses the supplied start through now when only a start bound is supplied', () => {
    const range = normalizeDateRange('2026-03-01', undefined, { now });
    expect(range.start.toISOString()).toBe('2026-03-01T00:00:00.000Z');
    expect(range.end.toISOString()).toBe(now.toISOString());
  });

  it('rejects a reversed range', () => {
    expect(() => normalizeDateRange('2026-03-05', '2026-03-01', { now })).toThrow(DateRangeError);
    try {
      normalizeDateRange('2026-03-05', '2026-03-01', { now });
    } catch (error) {
      expect((error as DateRangeError).code).toBe('INVALID_DATE_RANGE');
    }
  });

  it('rejects malformed dates', () => {
    expect(() => normalizeDateRange('not-a-date', undefined, { now })).toThrow(DateRangeError);
    expect(() => normalizeDateRange('', undefined, { now })).toThrow(DateRangeError);
  });

  it('rejects ranges larger than the 366-day maximum', () => {
    try {
      normalizeDateRange('2024-01-01', '2025-01-02', { now });
      throw new Error('expected rejection');
    } catch (error) {
      expect(error).toBeInstanceOf(DateRangeError);
      expect((error as DateRangeError).code).toBe('DATE_RANGE_TOO_LARGE');
    }
  });

  it('accepts a timestamp range exactly at the maximum (leap year included)', () => {
    const range = normalizeDateRange('2024-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z', {
      now,
    });
    expect(range.end.getTime() - range.start.getTime()).toBe(366 * DAY_MS);
  });

  it('accepts a full leap-year calendar range including the end day', () => {
    const range = normalizeDateRange('2024-01-01', '2024-12-31', { now });
    expect(range.end.getTime() - range.start.getTime()).toBe(366 * DAY_MS - 1);
  });

  it('counts a date-only range inclusively across the whole end day', () => {
    const range = normalizeDateRange('2026-03-01', '2026-03-01', { now });
    expect(range.start.toISOString()).toBe('2026-03-01T00:00:00.000Z');
    expect(range.end.toISOString()).toBe('2026-03-01T23:59:59.999Z');
  });
});
