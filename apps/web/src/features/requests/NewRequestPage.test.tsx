import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/ui/Toast';
import { setCsrfToken } from '../../lib/api/client';
import type { ComponentTypeView, MeView, RequestView } from '../../lib/api/types';
import { AuthProvider } from '../auth/AuthProvider';
import { NewRequestPage } from './NewRequestPage';

const FACILITY_ID = '22222222-2222-4222-8222-222222222222';
const COMPONENT_ID = '33333333-3333-4333-8333-333333333333';
const REQUEST_ID = '44444444-4444-4444-8444-444444444444';

const ME: MeView = {
  user: {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'operator@example.test',
    name: 'Test Operator',
    status: 'ACTIVE',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  globalRoles: [],
  memberships: [
    {
      id: '55555555-5555-4555-8555-555555555555',
      facilityId: FACILITY_ID,
      facilityCode: 'FAC-1',
      facilityName: 'Central Hospital',
      organizationId: '66666666-6666-4666-8666-666666666666',
      organizationName: 'Regional Blood Service',
      organizationCode: 'RBS',
      status: 'ACTIVE',
      role: 'HOSPITAL_STAFF',
    },
  ],
  effectivePermissions: ['request.self.create', 'request.read'],
};

const COMPONENT: ComponentTypeView = {
  id: COMPONENT_ID,
  code: 'RBC',
  name: 'Red blood cells',
  category: 'RED_CELLS',
  description: null,
  shelfLifeDays: 35,
  isActive: true,
};

const REQUEST: RequestView = {
  id: REQUEST_ID,
  publicCode: 'REQ-0001',
  facility: { id: FACILITY_ID, name: 'Central Hospital', code: 'FAC-1', organizationId: 'org-1' },
  requestedBy: { id: ME.user.id, email: ME.user.email, name: ME.user.name },
  urgency: 'NORMAL',
  status: 'DRAFT',
  requiredByAt: null,
  patientReferenceCode: 'WARD-42',
  operationalNotes: null,
  rejectionReason: null,
  cancellationReason: null,
  emergencyEscalatedAt: null,
  submittedAt: null,
  reviewedAt: null,
  approvedAt: null,
  rejectedAt: null,
  cancelledAt: null,
  fulfilledAt: null,
  expiredAt: null,
  ruleSetVersion: null,
  lines: [],
  createdAt: '2026-11-24T00:00:00.000Z',
  updatedAt: '2026-11-24T00:00:00.000Z',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function envelope(data: unknown) {
  return { data, meta: { requestId: 'req-test' } };
}

describe('request creation workflow', () => {
  let calls: Array<{ url: string; method: string; body: unknown }>;

  beforeEach(() => {
    calls = [];
    setCsrfToken('csrf-test');
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';
        calls.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
        if (url.includes('/users/me')) return Promise.resolve(jsonResponse(envelope(ME)));
        if (url.includes('/inventory/component-types')) {
          return Promise.resolve(jsonResponse(envelope([COMPONENT])));
        }
        if (url.endsWith('/api/v1/requests') && method === 'POST') {
          return Promise.resolve(jsonResponse(envelope(REQUEST)));
        }
        if (url.endsWith(`/api/v1/requests/${REQUEST_ID}/submit`) && method === 'POST') {
          return Promise.resolve(jsonResponse(envelope({ ...REQUEST, status: 'SUBMITTED' })));
        }
        return Promise.reject(new Error(`Unexpected fetch: ${method} ${url}`));
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    setCsrfToken(null);
  });

  it('creates and submits a request through the real API client', async () => {
    const user = userEvent.setup();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <MemoryRouter initialEntries={['/requests/new']}>
        <QueryClientProvider client={client}>
          <ToastProvider>
            <AuthProvider>
              <Routes>
                <Route path="/requests/new" element={<NewRequestPage />} />
                <Route path="/requests/:requestId" element={<div>Request detail reached</div>} />
              </Routes>
            </AuthProvider>
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    await screen.findByRole('option', { name: /Central Hospital \(FAC-1\)/i });
    await user.selectOptions(
      screen.getByRole('combobox', { name: /requesting facility/i }),
      FACILITY_ID,
    );
    await screen.findByRole('option', { name: /Red blood cells \(RBC\)/i });
    await user.selectOptions(
      screen.getByRole('combobox', { name: /component type/i }),
      COMPONENT_ID,
    );
    await user.type(screen.getByRole('textbox', { name: /patient reference code/i }), 'WARD-42');
    await user.click(screen.getByRole('button', { name: /create and submit/i }));

    expect(await screen.findByText('Request detail reached')).toBeInTheDocument();
    await waitFor(() =>
      expect(calls.some((call) => call.url.endsWith(`/requests/${REQUEST_ID}/submit`))).toBe(true),
    );
    const createCall = calls.find(
      (call) => call.method === 'POST' && call.url.endsWith('/requests'),
    );
    expect(createCall?.body).toMatchObject({
      facilityId: FACILITY_ID,
      urgency: 'NORMAL',
      patientReferenceCode: 'WARD-42',
      lines: [{ componentTypeId: COMPONENT_ID, quantityRequested: 1 }],
    });
  });
});
