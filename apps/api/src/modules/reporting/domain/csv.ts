import { MAX_EXPORT_ROWS } from './reporting.constants';

export type CsvCell = string | number | boolean | Date | null | undefined;

/** Spreadsheet applications treat cells beginning with these characters as formulas. */
const FORMULA_TRIGGER = /^[=+\-@\t\r]/;

export class ExportLimitError extends Error {
  constructor(
    readonly rowCount: number,
    readonly maxRows: number,
  ) {
    super(`Export row limit exceeded: ${rowCount} rows (maximum ${maxRows}).`);
    this.name = 'ExportLimitError';
  }
}

/**
 * Neutralize spreadsheet formula injection without changing the visible text.
 * A leading apostrophe makes the value text in Excel/LibreOffice/Sheets.
 */
export function sanitizeCsvString(value: string): string {
  return FORMULA_TRIGGER.test(value) ? `'${value}` : value;
}

/**
 * Escape a single CSV cell per RFC 4180. Strings are sanitized for formula
 * injection before quoting; numbers and dates are emitted as data, not text.
 */
export function escapeCsvCell(value: CsvCell): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }

  const sanitized = sanitizeCsvString(value);
  if (/[",\r\n]/.test(sanitized)) {
    return `"${sanitized.replace(/"/g, '""')}"`;
  }
  return sanitized;
}

/** Build a CRLF-delimited CSV document with a trailing newline. */
export function buildCsv(
  headers: readonly string[],
  rows: readonly (readonly CsvCell[])[],
): string {
  const lines: string[] = [headers.map((header) => escapeCsvCell(header)).join(',')];
  for (const row of rows) {
    lines.push(row.map((cell) => escapeCsvCell(cell)).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}

/**
 * Guard an export against unbounded result sets. Callers fetch at most
 * `MAX_EXPORT_ROWS + 1` rows so the check does not require a second query.
 */
export function assertWithinExportLimit(rowCount: number, maxRows: number = MAX_EXPORT_ROWS): void {
  if (rowCount > maxRows) {
    throw new ExportLimitError(rowCount, maxRows);
  }
}
