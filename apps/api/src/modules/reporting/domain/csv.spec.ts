import { describe, expect, it } from 'vitest';
import {
  assertWithinExportLimit,
  buildCsv,
  escapeCsvCell,
  ExportLimitError,
  sanitizeCsvString,
} from './csv';

describe('CSV reporting helpers', () => {
  it('escapes commas, quotes, and newlines per RFC 4180', () => {
    expect(escapeCsvCell('plain')).toBe('plain');
    expect(escapeCsvCell('a,b')).toBe('"a,b"');
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvCell('line1\nline2')).toBe('"line1\nline2"');
    expect(escapeCsvCell('line1\r\nline2')).toBe('"line1\r\nline2"');
  });

  it('neutralizes spreadsheet formula injection', () => {
    expect(sanitizeCsvString('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(sanitizeCsvString('+1')).toBe("'+1");
    expect(sanitizeCsvString('-1')).toBe("'-1");
    expect(sanitizeCsvString('@cmd')).toBe("'@cmd");
    expect(sanitizeCsvString('\tpayload')).toBe("'\tpayload");
    expect(escapeCsvCell('=1+1')).toBe("'=1+1");
  });

  it('does not alter values that merely contain a formula trigger later in the string', () => {
    expect(sanitizeCsvString('a=b')).toBe('a=b');
  });

  it('emits non-string cells as data', () => {
    expect(escapeCsvCell(null)).toBe('');
    expect(escapeCsvCell(undefined)).toBe('');
    expect(escapeCsvCell(0)).toBe('0');
    expect(escapeCsvCell(Number.NaN)).toBe('');
    expect(escapeCsvCell(true)).toBe('true');
    expect(escapeCsvCell(false)).toBe('false');
    expect(escapeCsvCell(new Date('2026-03-01T00:00:00.000Z'))).toBe('2026-03-01T00:00:00.000Z');
  });

  it('builds CRLF-delimited output with a trailing newline', () => {
    const csv = buildCsv(
      ['code', 'value'],
      [
        ['A', 1],
        ['B', 'x,y'],
      ],
    );
    expect(csv).toBe('code,value\r\nA,1\r\nB,"x,y"\r\n');
  });

  it('enforces the export row limit without allowing off-by-one rows', () => {
    expect(() => assertWithinExportLimit(10, 10)).not.toThrow();
    expect(() => assertWithinExportLimit(11, 10)).toThrow(ExportLimitError);
  });
});
