export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

const SAFE_PATH_BASE = 'http://hemavault.internal';

/**
 * Accepts only a path inside the application origin. Browser URL parsing
 * normalises backslashes to slashes, so `/\evil.test` would otherwise become
 * `//evil.test`; encoded separators and control characters are rejected too.
 */
export function isSafeInternalPath(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0) return false;
  if (!value.startsWith('/') || value.startsWith('//')) return false;
  for (const character of value) {
    const code = character.charCodeAt(0);
    if (character === '\\' || code <= 0x1f || code === 0x7f) return false;
  }
  if (/%2f|%5c/i.test(value)) return false;
  try {
    const url = new URL(value, SAFE_PATH_BASE);
    return url.origin === SAFE_PATH_BASE && (url.protocol === 'http:' || url.protocol === 'https:');
  } catch {
    return false;
  }
}

export function defaultReportRange(): { startDate: string; endDate: string } {
  const end = new Date();
  const start = new Date(end.getTime() - 29 * 86_400_000);
  return { startDate: start.toISOString().slice(0, 10), endDate: end.toISOString().slice(0, 10) };
}
