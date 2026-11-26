import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../components/ui/Toast';
import { AuthContext, type AuthContextValue } from '../features/auth/auth-context';
import type { MeView } from '../lib/api/types';
import * as notificationsApi from '../lib/api/notifications';
import { AppShell } from './AppShell';

vi.mock('../lib/api/notifications', () => ({
  listNotifications: vi.fn(),
  openNotificationStream: vi.fn(),
}));

const ME: MeView = {
  user: {
    id: '66666666-6666-4666-8666-666666666666',
    email: 'operator@example.test',
    name: 'Test Operator',
    status: 'ACTIVE',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  globalRoles: [],
  memberships: [],
  effectivePermissions: [],
};

const signOut = vi.fn(async () => undefined);

function authValue(): AuthContextValue {
  return {
    status: 'authenticated',
    me: ME,
    authError: null,
    isRetrying: false,
    can: () => false,
    canAny: () => false,
    hasRole: () => false,
    signIn: async () => undefined,
    signOut,
    refresh: async () => undefined,
    retry: async () => undefined,
  };
}

function renderShell() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <ToastProvider>
          <AuthContext.Provider value={authValue()}>
            <AppShell />
          </AuthContext.Provider>
        </ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('account menu sign-out', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(notificationsApi.listNotifications).mockResolvedValue({
      items: [],
      total: 0,
      unreadCount: 0,
      limit: 1,
      offset: 0,
    });
  });

  it('requires named confirmation before revoking all sessions', async () => {
    const user = userEvent.setup();
    renderShell();

    await user.click(screen.getByRole('button', { name: 'Account menu' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Sign out of all sessions' }));

    expect(signOut).not.toHaveBeenCalled();
    expect(
      await screen.findByRole('heading', { name: 'Sign out of all sessions?' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Sign out everywhere' }));

    await waitFor(() => expect(signOut).toHaveBeenCalledWith({ allSessions: true }));
  });
});
