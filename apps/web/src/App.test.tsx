import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { ToastProvider } from './components/ui/Toast';
import { AuthProvider } from './features/auth/AuthProvider';
import type { MeView } from './lib/api/types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const ME: MeView = {
  user: {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'operator@example.test',
    name: 'Test Operator',
    status: 'ACTIVE',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  globalRoles: ['FACILITY_MANAGER'],
  memberships: [],
  effectivePermissions: ['notification.read', 'campaign.read'],
};

let currentSession: MeView | null = ME;

function renderApp(path: string, session: MeView | null) {
  currentSession = session;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={client}>
        <ToastProvider>
          <AuthProvider>
            <App />
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('router and session bootstrap', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/v1/users/me')) {
          return Promise.resolve(
            currentSession
              ? jsonResponse({ data: currentSession, meta: { requestId: 'req-test' } })
              : jsonResponse(
                  {
                    error: {
                      code: 'UNAUTHENTICATED',
                      message: 'Authentication is required.',
                      requestId: 'req-test',
                    },
                  },
                  401,
                ),
          );
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('redirects an anonymous visitor to sign-in with a return path', async () => {
    renderApp('/profile', null);
    expect(await screen.findByRole('heading', { name: 'Sign in', level: 1 })).toBeInTheDocument();
  });

  it('renders the authenticated shell and profile page', async () => {
    renderApp('/profile', ME);
    expect(
      await screen.findByRole('heading', { name: 'Profile settings', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText('Facility operations workspace')).toBeInTheDocument();
    expect(screen.getByDisplayValue('operator@example.test')).toBeInTheDocument();
  });

  it('shows the forbidden page when the permission is missing', async () => {
    renderApp('/my-donations', ME);
    expect(
      await screen.findByRole('heading', { name: 'You do not have access to this area', level: 1 }),
    ).toBeInTheDocument();
  });

  it('shows the not-found page for unknown routes', async () => {
    renderApp('/does-not-exist', ME);
    expect(
      await screen.findByRole('heading', { name: 'Page not found', level: 1 }),
    ).toBeInTheDocument();
  });

  it('does not write session data to browser storage', async () => {
    const localStorageSet = vi.spyOn(window.localStorage, 'setItem');
    const sessionStorageSet = vi.spyOn(window.sessionStorage, 'setItem');
    renderApp('/profile', ME);
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Profile settings' })).toBeInTheDocument(),
    );
    expect(localStorageSet).not.toHaveBeenCalled();
    expect(sessionStorageSet).not.toHaveBeenCalled();
    localStorageSet.mockRestore();
    sessionStorageSet.mockRestore();
  });
});
