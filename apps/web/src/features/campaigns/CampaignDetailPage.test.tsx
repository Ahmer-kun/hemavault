import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/ui/Toast';
import { AuthContext, type AuthContextValue } from '../auth/auth-context';
import type { CampaignView, DonationView, MeView, RegistrationView } from '../../lib/api/types';
import * as campaignApi from '../../lib/api/campaigns';
import type { CampaignCheckInResult } from '../../lib/api/campaigns';
import { CampaignDetailPage } from './CampaignDetailPage';

vi.mock('../../lib/api/campaigns', () => ({
  listCampaigns: vi.fn(),
  getCampaign: vi.fn(),
  createCampaign: vi.fn(),
  updateCampaign: vi.fn(),
  publishCampaign: vi.fn(),
  cancelCampaign: vi.fn(),
  registerForCampaign: vi.fn(),
  cancelCampaignRegistration: vi.fn(),
  getMyCampaignRegistration: vi.fn(),
  listCampaignRegistrations: vi.fn(),
  checkInCampaignRegistration: vi.fn(),
}));

const FACILITY = {
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Central Hospital',
  code: 'CENTRAL',
};

const CAMPAIGN: CampaignView = {
  id: '11111111-1111-4111-8111-111111111111',
  facilityId: FACILITY.id,
  facility: FACILITY,
  name: 'Community Blood Drive',
  description: 'Walk-in donations welcome.',
  location: 'Main hall',
  startsAt: '2099-01-01T08:00:00.000Z',
  endsAt: '2099-01-01T16:00:00.000Z',
  targetUnits: 20,
  capacity: 50,
  status: 'PUBLISHED',
  registrationCount: 2,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
};

const DONOR = {
  id: '33333333-3333-4333-8333-333333333333',
  publicCode: 'DONOR-1',
  name: 'Ada Lovelace',
};

const REGISTERED: RegistrationView = {
  id: '44444444-4444-4444-8444-444444444444',
  campaignId: CAMPAIGN.id,
  donor: DONOR,
  status: 'CONFIRMED',
  checkedInAt: null,
  createdAt: '2026-01-03T00:00:00.000Z',
};

const CHECKED_IN: RegistrationView = {
  ...REGISTERED,
  status: 'CHECKED_IN',
  checkedInAt: '2026-11-24T10:00:00.000Z',
};

const DONATION: DonationView = {
  id: '55555555-5555-4555-8555-555555555555',
  publicCode: 'DON-1',
  donor: DONOR,
  facility: FACILITY,
  campaign: { id: CAMPAIGN.id, name: CAMPAIGN.name },
  state: 'CHECKED_IN',
  scheduledFor: CAMPAIGN.startsAt,
  checkedInAt: CHECKED_IN.checkedInAt,
  collectedAt: null,
  volumeMl: null,
  bloodGroup: null,
  screening: null,
  createdAt: REGISTERED.createdAt,
  updatedAt: CHECKED_IN.checkedInAt ?? REGISTERED.createdAt,
};

const CHECKED_IN_AT = '2026-11-24T10:00:00.000Z';

const CHECK_IN_RESULT: CampaignCheckInResult = {
  donor: DONOR,
  registrationStatus: 'CHECKED_IN',
  registrationCheckedInAt: CHECKED_IN_AT,
  donation: DONATION,
};

const ME: MeView = {
  user: {
    id: '66666666-6666-4666-8666-666666666666',
    email: 'coordinator@example.test',
    name: 'Drive Coordinator',
    status: 'ACTIVE',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  globalRoles: [],
  memberships: [],
  effectivePermissions: [],
};

let registrations: RegistrationView[];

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

function renderPage(permissions: string[]) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <MemoryRouter initialEntries={[`/campaigns/${CAMPAIGN.id}`]}>
      <QueryClientProvider client={client}>
        <ToastProvider>
          <AuthContext.Provider value={authValue(permissions)}>
            <Routes>
              <Route path="/campaigns/:campaignId" element={<CampaignDetailPage />} />
            </Routes>
          </AuthContext.Provider>
        </ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('campaign detail registration affordances', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    registrations = [REGISTERED];
    vi.mocked(campaignApi.getCampaign).mockResolvedValue(CAMPAIGN);
    vi.mocked(campaignApi.getMyCampaignRegistration).mockResolvedValue(null);
    vi.mocked(campaignApi.listCampaignRegistrations).mockImplementation(async () => registrations);
    vi.mocked(campaignApi.checkInCampaignRegistration).mockResolvedValue(CHECK_IN_RESULT);
  });

  it('posts a staff check-in and refreshes the registration state', async () => {
    const user = userEvent.setup();
    vi.mocked(campaignApi.checkInCampaignRegistration).mockImplementation(async () => {
      registrations = [CHECKED_IN];
      return CHECK_IN_RESULT;
    });
    renderPage(['campaign.manage_registrations', 'donation.update']);

    await user.click(
      await screen.findByRole('button', { name: 'Check in Ada Lovelace' }, { timeout: 5000 }),
    );

    await waitFor(() =>
      expect(campaignApi.checkInCampaignRegistration).toHaveBeenCalledWith(
        CAMPAIGN.id,
        DONOR.publicCode,
      ),
    );
    expect(await screen.findByText('Checked In', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Check in Ada Lovelace' })).not.toBeInTheDocument();
    expect(vi.mocked(campaignApi.listCampaignRegistrations).mock.calls.length).toBeGreaterThan(1);
  });

  it('hides staff check-in when donation update permission is missing', async () => {
    renderPage(['campaign.manage_registrations']);

    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Check in Ada Lovelace' })).not.toBeInTheDocument();
  });

  it('does not offer self-cancellation after check-in', async () => {
    vi.mocked(campaignApi.getMyCampaignRegistration).mockResolvedValue(CHECKED_IN);
    renderPage([]);

    expect(await screen.findByText('Your registration')).toBeInTheDocument();
    expect(screen.getByText('Checked In')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Cancel my registration' }),
    ).not.toBeInTheDocument();
  });

  it('keeps self-cancellation available for a confirmed registration', async () => {
    vi.mocked(campaignApi.getMyCampaignRegistration).mockResolvedValue(REGISTERED);
    renderPage([]);

    expect(
      await screen.findByRole('button', { name: 'Cancel my registration' }),
    ).toBeInTheDocument();
  });
});
