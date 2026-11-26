import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DevConsoleEmailProvider } from './dev-email-provider';

describe('DevConsoleEmailProvider', () => {
  afterEach(() => vi.restoreAllMocks());

  it('keeps the token in the test outbox but never writes it to logs', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const provider = new DevConsoleEmailProvider();
    const outbound = {
      to: 'staff@example.invalid',
      subject: 'Reset your password',
      body: 'Token: reset-secret-token',
      tokenValue: 'reset-secret-token',
      expiresAt: new Date('2026-11-24T12:00:00Z'),
    };

    await provider.sendPasswordResetEmail(outbound);

    expect(provider.outbox).toEqual([outbound]);
    const logged = log.mock.calls.flat().join(' ');
    expect(logged).toContain('PASSWORD_RESET');
    expect(logged).not.toContain('reset-secret-token');
    expect(logged).toContain('<redacted>');
  });
});
