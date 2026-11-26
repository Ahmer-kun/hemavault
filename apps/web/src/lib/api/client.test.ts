import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  apiDownload,
  apiFetch,
  errorMessage,
  fieldErrorsFrom,
  getCsrfToken,
  readCookie,
  setCsrfToken,
} from './client';
import { AUTH_UNAUTHORIZED_EVENT } from './client';

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

describe('api client', () => {
  beforeEach(() => {
    setCsrfToken(null);
    document.cookie = 'blood_ops_csrf=; max-age=0; path=/';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    setCsrfToken(null);
  });

  it('unwraps the v1 envelope and sends credentials', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(jsonResponse({ data: { ok: true }, meta: { requestId: 'r1' } })),
    );
    vi.stubGlobal('fetch', fetchMock);
    const result = await apiFetch<{ ok: boolean }>('/health/ready');
    expect(result).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/health/ready');
    expect(init.credentials).toBe('include');
    expect(init.headers).toMatchObject({ Accept: 'application/json' });
  });

  it('serialises query parameters and omits empty values', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(jsonResponse({ data: {} })));
    vi.stubGlobal('fetch', fetchMock);
    await apiFetch('/things', {
      query: { facilityId: 'f1', limit: 20, search: '', offset: undefined },
    });
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe(
      '/api/v1/things?facilityId=f1&limit=20',
    );
  });

  it('sends the in-memory CSRF token on mutations', async () => {
    setCsrfToken('in-memory-token');
    const fetchMock = vi.fn(() => Promise.resolve(jsonResponse({ data: { ok: true } })));
    vi.stubGlobal('fetch', fetchMock);
    await apiFetch('/things', { method: 'POST', body: { name: 'x' } });
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect((init.headers as Record<string, string>)['X-CSRF-Token']).toBe('in-memory-token');
    expect(init.body).toBe(JSON.stringify({ name: 'x' }));
  });

  it('falls back to the readable CSRF cookie after a page reload', () => {
    document.cookie = 'blood_ops_csrf=cookie-token; path=/';
    expect(readCookie('blood_ops_csrf')).toBe('cookie-token');
    expect(getCsrfToken()).toBe('cookie-token');
    setCsrfToken('newer-token');
    expect(getCsrfToken()).toBe('newer-token');
  });

  it('never writes the CSRF token or session data into browser storage', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    setCsrfToken('in-memory-token');
    document.cookie = 'blood_ops_csrf=cookie-token; path=/';
    getCsrfToken();
    expect(setItem).not.toHaveBeenCalled();
    setItem.mockRestore();
  });

  it('throws a structured ApiError for error envelopes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          jsonResponse(
            {
              error: {
                code: 'FORBIDDEN',
                message: 'Permission required',
                details: { name: ['Name is required'] },
                requestId: 'r2',
              },
            },
            403,
          ),
        ),
      ),
    );
    const error = await apiFetch('/secure').catch((cause: unknown) => cause);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Permission required',
      requestId: 'r2',
      isForbidden: true,
    });
    expect(fieldErrorsFrom(error)).toEqual({ name: 'Name is required' });
    expect(errorMessage(error)).toBe('Permission required');
  });

  it('dispatches an unauthorized event unless suppressed', async () => {
    const listener = vi.fn();
    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, listener);
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          jsonResponse({ error: { code: 'UNAUTHENTICATED', message: 'Sign in required' } }, 401),
        ),
      ),
    );
    await apiFetch('/secure').catch(() => undefined);
    expect(listener).toHaveBeenCalledTimes(1);
    await apiFetch('/secure', { suppressAuthEvent: true }).catch(() => undefined);
    expect(listener).toHaveBeenCalledTimes(1);
    window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, listener);
  });

  it('maps network failures without leaking the underlying error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new Error('secret transport detail'))),
    );
    const error = await apiFetch('/things').catch((cause: unknown) => cause);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
    expect(String(error)).not.toContain('secret transport detail');
  });

  it('parses download metadata from response headers', async () => {
    const blob = new Blob(['a,b\n1,2'], { type: 'text/csv' });
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response(blob, {
            status: 200,
            headers: {
              'Content-Disposition': 'attachment; filename="donations.csv"',
              'X-Report-Row-Count': '2',
            },
          }),
        ),
      ),
    );
    const result = await apiDownload('/reports/donations', { facilityId: 'f1' });
    expect(result.fileName).toBe('donations.csv');
    expect(result.rowCount).toBe(2);
    expect(result.blob.size).toBeGreaterThan(0);
  });

  it('explains CSRF violations in operator language', () => {
    const error = new ApiError({
      status: 403,
      code: 'CSRF_VIOLATION',
      message: 'Invalid CSRF token',
    });
    expect(errorMessage(error)).toMatch(/reload the page and sign in again/i);
  });
});
