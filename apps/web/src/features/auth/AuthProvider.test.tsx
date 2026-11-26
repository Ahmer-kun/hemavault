import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { type ReactNode } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/ui/Toast';
import { AUTH_UNAUTHORIZED_EVENT, getCsrfToken, setCsrfToken } from '../../lib/api/client';
import type { MeView } from '../../lib/api/types';
import { AuthProvider } from './AuthProvider';
import { RequireAuth } from './guards';
import { useAuth } from './useAuth';

const ME: MeView = {
  user: {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'operator@example.test',
    name: 'Test Operator',
    status: 'ACTIVE',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  globalRoles: ['PLATFORM_ADMIN'],
  memberships: [],
  effectivePermissions: ['inventory.read', 'report.read'],
};

type MeOutcome = 'unauthenticated' | 'success' | 'server-error' | 'network-error' | 'deferred';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function envelope(data: unknown) {
  return { data, meta: { requestId: 'req-test' } };
}

function SignInStub() {
  const location = useLocation();
  const from = new URLSearchParams(location.search).get('from');
  return <div>Sign in screen {from ? `from=${from}` : ''}</div>;
}

function renderGuard(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={client}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route
                path="/inventory"
                element={
                  <RequireAuth>
                    <div>Protected content</div>
                  </RequireAuth>
                }
              />
              <Route path="/sign-in" element={<SignInStub />} />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('AuthProvider', () => {
  let signedIn = false;
  let meOutcome: MeOutcome = 'unauthenticated';
  let resolveDeferredMe: ((response: Response) => void) | null = null;

  function wrapper({ children }: { children: ReactNode }) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return (
      <QueryClientProvider client={client}>
        <ToastProvider>
          <AuthProvider>{children}</AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    );
  }

  beforeEach(() => {
    signedIn = false;
    meOutcome = 'unauthenticated';
    resolveDeferredMe = null;
    setCsrfToken(null);
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes('/users/me')) {
          if (signedIn) return Promise.resolve(jsonResponse(envelope(ME)));
          switch (meOutcome) {
            case 'success':
              return Promise.resolve(jsonResponse(envelope(ME)));
            case 'server-error':
              return Promise.resolve(
                jsonResponse(
                  {
                    error: {
                      code: 'INTERNAL_SERVER_ERROR',
                      message: 'Connection string: secret-value',
                    },
                  },
                  500,
                ),
              );
            case 'network-error':
              return Promise.reject(new Error('Failed to fetch'));
            case 'deferred':
              return new Promise<Response>((resolve) => {
                resolveDeferredMe = resolve;
              });
            default:
              return Promise.resolve(
                jsonResponse(
                  { error: { code: 'UNAUTHENTICATED', message: 'Sign in required' } },
                  401,
                ),
              );
          }
        }
        if (url.includes('/auth/login')) {
          const body = JSON.parse(String(init?.body)) as { email: string; password: string };
          if (body.email !== 'operator@example.test' || body.password !== 'correct-horse') {
            return Promise.resolve(
              jsonResponse(
                { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid credentials' } },
                401,
              ),
            );
          }
          signedIn = true;
          return Promise.resolve(
            jsonResponse(
              envelope({
                user: ME.user,
                csrfToken: 'csrf-from-login',
                expiresAt: '2026-11-25T00:00:00.000Z',
                rotated: true,
              }),
            ),
          );
        }
        if (url.includes('/auth/logout') || url.includes('/auth/logout-all')) {
          signedIn = false;
          setCsrfToken(null);
          return Promise.resolve(envelope({ message: 'Signed out' }));
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    setCsrfToken(null);
  });

  it('bootstraps anonymous sessions and exposes permission helpers', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('anonymous'));
    expect(result.current.me).toBeNull();
    expect(result.current.authError).toBeNull();
    expect(result.current.can('inventory.read')).toBe(false);
    expect(result.current.canAny(['inventory.read', 'report.read'])).toBe(false);
  });

  it('keeps the login CSRF token in memory and never in browser storage', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('anonymous'));
    await act(async () => {
      await result.current.signIn('operator@example.test', 'correct-horse');
    });
    expect(result.current.status).toBe('authenticated');
    expect(result.current.authError).toBeNull();
    expect(result.current.can('inventory.read')).toBe(true);
    expect(result.current.hasRole('PLATFORM_ADMIN')).toBe(true);
    expect(getCsrfToken()).toBe('csrf-from-login');
    expect(setItem).not.toHaveBeenCalled();
    setItem.mockRestore();
  });

  it('rejects bad credentials without changing the session', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('anonymous'));
    await expect(
      act(async () => {
        await result.current.signIn('operator@example.test', 'wrong');
      }),
    ).rejects.toThrow('Invalid credentials');
    expect(result.current.status).toBe('anonymous');
  });

  it('clears the session on sign-out', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('anonymous'));
    await act(async () => {
      await result.current.signIn('operator@example.test', 'correct-horse');
    });
    await act(async () => {
      await result.current.signOut();
    });
    expect(result.current.status).toBe('anonymous');
    expect(result.current.me).toBeNull();
    expect(result.current.authError).toBeNull();
    expect(getCsrfToken()).toBeNull();
  });

  it('clears the session when the API reports an expired session', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('anonymous'));
    await act(async () => {
      await result.current.signIn('operator@example.test', 'correct-horse');
    });
    act(() => {
      window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT));
    });
    await waitFor(() => expect(result.current.status).toBe('anonymous'));
    expect(result.current.me).toBeNull();
  });

  it('reports a 500 bootstrap failure as an error with safe copy and recovers on retry', async () => {
    meOutcome = 'server-error';
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.me).toBeNull();
    expect(result.current.authError).toContain("couldn't verify your session");
    expect(result.current.authError).not.toContain('secret-value');

    meOutcome = 'success';
    await act(async () => {
      await result.current.retry();
    });
    expect(result.current.status).toBe('authenticated');
    expect(result.current.me?.user.email).toBe('operator@example.test');
    expect(result.current.authError).toBeNull();
  });

  it('reports a rejected network request as an error rather than a signed-out session', async () => {
    meOutcome = 'network-error';
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.authError).toContain('service could not be reached');
    expect(result.current.authError).not.toContain('Failed to fetch');
    expect(result.current.isRetrying).toBe(false);
  });

  it('redirects an anonymous bootstrap to sign-in with the attempted path', async () => {
    renderGuard('/inventory?view=all');
    expect(await screen.findByText('Sign in screen from=/inventory?view=all')).toBeInTheDocument();
    expect(screen.queryByText('Protected content')).not.toBeInTheDocument();
  });

  it('shows an accessible error state with a busy retry instead of redirecting on 500', async () => {
    meOutcome = 'server-error';
    renderGuard('/inventory?view=all');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/check your connection and try again/i);
    expect(screen.queryByText(/^Sign in screen/)).not.toBeInTheDocument();

    meOutcome = 'deferred';
    fireEvent.click(within(alert).getByRole('button', { name: /retry/i }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /retrying/i })).toHaveAttribute(
        'aria-busy',
        'true',
      ),
    );
    expect(screen.queryByText(/^Sign in screen/)).not.toBeInTheDocument();

    await act(async () => {
      resolveDeferredMe?.(jsonResponse(envelope(ME)));
    });
    expect(await screen.findByText('Protected content')).toBeInTheDocument();
  });
});
