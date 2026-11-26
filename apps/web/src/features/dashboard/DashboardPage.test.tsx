import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/ui/Toast';
import { AuthContext, type AuthContextValue } from '../auth/auth-context';
import type { MeView, PageResult, RequestView } from '../../lib/api/types';
import * as donationsApi from '../../lib/api/donations';
import * as inventoryApi from '../../lib/api/inventory';
import * as notificationsApi from '../../lib/api/notifications';
import * as requestsApi from '../../lib/api/requests';
import * as transfersApi from '../../lib/api/transfers';
import { DashboardPage } from './DashboardPage';

vi.mock('../../lib/api/donations', () => ({ listDonations: vi.fn() }));
vi.mock('../../lib/api/inventory', () => ({ listUnits: vi.fn() }));
vi.mock('../../lib/api/notifications', () => ({ listNotifications: vi.fn() }));
vi.mock('../../lib/api/reports', () => ({ fetchAnalyticsSummary: vi.fn() }));
vi.mock('../../lib/api/requests', () => ({ listRequests: vi.fn() }));
vi.mock('../../lib/api/transfers', () => ({ listTransfers: vi.fn() }));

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

function authValue(permissions: string[]): AuthContextValue {
  const granted = new Set(permissions);
  return {
    status: 'authenticated',
    me: ME,
    authError: null,
    isRetrying: false,
    can: (permission) => granted.has(permission),
    canAny: (requested) => requested.some((permission) => granted.has(permission)),
    hasRole: () => false,
    signIn: async () => undefined,
    signOut: async () => undefined,
    refresh: async () => undefined,
    retry: async () => undefined,
  };
}

function renderDashboard(permissions: string[]) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <ToastProvider>
          <AuthContext.Provider value={authValue(permissions)}>
            <DashboardPage />
          </AuthContext.Provider>
        </ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('dashboard fallback metric states', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requestsApi.listRequests).mockResolvedValue({
      items: [],
      total: 0,
      limit: 5,
      offset: 0,
    });
    vi.mocked(inventoryApi.listUnits).mockResolvedValue([]);
    vi.mocked(donationsApi.listDonations).mockResolvedValue({
      items: [],
      total: 0,
      limit: 1,
      offset: 0,
    });
    vi.mocked(transfersApi.listTransfers).mockResolvedValue({
      items: [],
      total: 0,
      limit: 1,
      offset: 0,
    });
    vi.mocked(notificationsApi.listNotifications).mockResolvedValue({
      items: [],
      total: 0,
      unreadCount: 0,
      limit: 5,
      offset: 0,
    });
  });

  it('shows loading while a fallback metric query is pending', async () => {
    vi.mocked(requestsApi.listRequests).mockImplementation(
      () => new Promise<PageResult<RequestView>>(() => undefined),
    );
    renderDashboard(['request.read']);

    expect(await screen.findByText('Loading requests awaiting review...')).toBeInTheDocument();
  });

  it('shows an explicit error with a working retry action', async () => {
    const user = userEvent.setup();
    vi.mocked(requestsApi.listRequests).mockRejectedValue(new Error('Queue service unavailable'));
    renderDashboard(['request.read']);

    expect(await screen.findByText('Requests awaiting review unavailable')).toBeInTheDocument();
    const [retryButton] = screen.getAllByRole('button', { name: 'Try again' });
    expect(retryButton).toBeDefined();
    if (retryButton) await user.click(retryButton);
    expect(requestsApi.listRequests).toHaveBeenCalledTimes(2);
  });

  it('shows an explicit empty state when a fallback metric has no records', async () => {
    renderDashboard(['request.read']);

    expect((await screen.findAllByText('No requests awaiting review')).length).toBeGreaterThan(0);
  });
});
