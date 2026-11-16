/** Phase 7 reporting defaults. All ranges are inclusive and evaluated in UTC. */
export const DEFAULT_REPORT_RANGE_DAYS = 30;
export const MAX_REPORT_RANGE_DAYS = 366;
export const MAX_EXPORT_ROWS = 10_000;
export const DEFAULT_EXPIRING_WINDOW_DAYS = 30;
export const MAX_EXPIRING_WINDOW_DAYS = 365;
export const DEFAULT_EXPIRING_PAGE_SIZE = 50;
export const MAX_EXPIRING_PAGE_SIZE = 200;

/** Existing catalogue permissions reused by reporting (ADR-050). */
export const REPORT_READ_PERMISSION = 'report.read';
export const REPORT_EXPORT_PERMISSION = 'report.export';

/** Audit action recorded for every successful export. */
export const REPORT_EXPORT_ACTION = 'REPORT_EXPORTED';
