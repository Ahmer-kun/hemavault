import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../components/ui/Toast';
import { AuthProvider } from '../features/auth/AuthProvider';
import type { CampaignView, MeView, PageResult } from '../lib/api/types';
import { AppRoutes } from './Router';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function envelope<T>(data: T) {
  return jsonResponse({ data, meta: { requestId: 'req-test' } });
}

const ME: MeView = {
  user: {
    id: '66666666-6666-4666-8666-666666666666',
    email: 'donor@example.test',
    name: 'Registered Donor',
    status: 'ACTIVE',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  globalRoles: [],
  memberships: [],
  effectivePermissions: [],
};

const CAMPAIGN: CampaignView = {
  id: '11111111-1111-4111-8111-111111111111',
  facilityId: '22222222-2222-4222-8222-222222222222',
  facility: {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Central Hospital',
    code: 'CENTRAL',
  },
  name: 'Community Blood Drive',
  description: null,
  location: 'Main hall',
  startsAt: '2099-01-01T08:00:00.000Z',
  endsAt: '2099-01-01T16:00:00.000Z',
  targetUnits: null,
  capacity: 50,
  status: 'PUBLISHED',
  registrationCount: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
};

function renderApp(path: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={client}>
        <ToastProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('published campaign routes', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/v1/users/me')) return Promise.resolve(envelope(ME));
        if (url.includes('/registrations/me')) return Promise.resolve(envelope(null));
        if (url === `/api/v1/campaigns/${CAMPAIGN.id}`) return Promise.resolve(envelope(CAMPAIGN));
        if (url.startsWith('/api/v1/campaigns?')) {
          const page: PageResult<CampaignView> = {
            items: [CAMPAIGN],
            total: 1,
            limit: 20,
            offset: 0,
          };
          return Promise.resolve(envelope(page));
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lets any authenticated actor view the campaign list', async () => {
    renderApp('/campaigns');

    expect(
      await screen.findByRole('heading', { name: 'Donation campaigns', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.queryByText('You do not have access to this area')).not.toBeInTheDocument();
  });

  it('lets any authenticated actor view a published campaign detail page', async () => {
    renderApp(`/campaigns/${CAMPAIGN.id}`);

    expect(
      await screen.findByRole('heading', { name: CAMPAIGN.name, level: 1 }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Registered donors')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit details' })).not.toBeInTheDocument();
  });
});
