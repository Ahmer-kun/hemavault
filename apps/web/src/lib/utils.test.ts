import { describe, expect, it } from 'vitest';
import { isSafeInternalPath } from './utils';

describe('isSafeInternalPath', () => {
  it.each(['/', '/profile', '/requests?status=PENDING#lines', '/api-docs'])(
    'accepts the application path %s',
    (value) => {
      expect(isSafeInternalPath(value)).toBe(true);
    },
  );

  it.each([
    '',
    'profile',
    '//evil.test',
    '/\\evil.test',
    '/%2F%5Cevil.test',
    'https://evil.test',
    'javascript:alert(1)',
    '/safe\u0000',
    '/safe\n',
  ])('rejects the unsafe redirect value %j', (value) => {
    expect(isSafeInternalPath(value)).toBe(false);
  });

  it('rejects non-string values', () => {
    expect(isSafeInternalPath(null)).toBe(false);
    expect(isSafeInternalPath(undefined)).toBe(false);
    expect(isSafeInternalPath(42)).toBe(false);
  });
});
