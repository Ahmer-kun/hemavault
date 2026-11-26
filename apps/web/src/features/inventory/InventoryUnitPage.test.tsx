import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/ui/Toast';
import { AuthContext, type AuthContextValue } from '../auth/auth-context';
import type { InventoryUnit, MeView, UnitState } from '../../lib/api/types';
import * as inventoryApi from '../../lib/api/inventory';
import { InventoryUnitPage } from './InventoryUnitPage';

vi.mock('../../lib/api/inventory', () => ({
  listUnits: vi.fn(),
  getUnit: vi.fn(),
  listUnitMovements: vi.fn(),
  inventorySummary: vi.fn(),
  expiringUnits: vi.fn(),
  listComponentTypes: vi.fn(),
  listStorageLocations: vi.fn(),
  moveUnit: vi.fn(),
  quarantineUnit: vi.fn(),
  discardUnit: vi.fn(),
  reconcileUnit: vi.fn(),
}));

const UNIT_ID = '77777777-7777-4777-8777-777777777777';

const ME: MeView = {
  user: {
    id: '66666666-6666-4666-8666-666666666666',
    email: 'operator@example.test',
    name: 'Inventory Operator',
    status: 'ACTIVE',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  globalRoles: [],
  memberships: [],
  effectivePermissions: [],
};

function authValue(): AuthContextValue {
  return {
    status: 'authenticated',
    me: ME,
    authError: null,
    isRetrying: false,
    can: (permission) => permission === 'inventory.quarantine',
    canAny: (permissions) => permissions.includes('inventory.quarantine'),
    hasRole: () => false,
    signIn: async () => undefined,
    signOut: async () => undefined,
    refresh: async () => undefined,
    retry: async () => undefined,
  };
}

function makeUnit(state: UnitState): InventoryUnit {
  return {
    id: UNIT_ID,
    publicCode: 'UNIT-1',
    donationId: '88888888-8888-4888-8888-888888888888',
    componentTypeId: '99999999-9999-4999-8999-999999999999',
    facilityId: '22222222-2222-4222-8222-222222222222',
    storageLocationId: null,
    bloodGroup: 'O_POS',
    state,
    volumeMl: 350,
    collectionAt: '2026-11-20T08:00:00.000Z',
    processedAt: null,
    expiresAt: '2099-12-20T08:00:00.000Z',
    releasedAt: null,
    discardedAt: null,
    recalledAt: null,
    receivedAt: null,
    issuedAt: null,
    createdAt: '2026-11-20T09:00:00.000Z',
    updatedAt: '2026-11-20T09:00:00.000Z',
    componentType: {
      id: '99999999-9999-4999-8999-999999999999',
      code: 'RBC',
      name: 'Red blood cells',
      category: 'Red cells',
      description: null,
      shelfLifeDays: 35,
      isActive: true,
    },
    storageLocation: null,
    facility: {
      id: '22222222-2222-4222-8222-222222222222',
      name: 'Central Hospital',
      code: 'CENTRAL',
    },
    movements: [],
  };
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <MemoryRouter initialEntries={[`/inventory/${UNIT_ID}`]}>
      <QueryClientProvider client={client}>
        <ToastProvider>
          <AuthContext.Provider value={authValue()}>
            <Routes>
              <Route path="/inventory/:unitId" element={<InventoryUnitPage />} />
            </Routes>
          </AuthContext.Provider>
        </ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('inventory quarantine affordance', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each<[UnitState, boolean]>([
    ['COLLECTED', true],
    ['AVAILABLE', true],
    ['RESERVED', false],
    ['ISSUED', false],
  ])('enables quarantine only for a valid %s state', async (state, expectedEnabled) => {
    vi.mocked(inventoryApi.getUnit).mockResolvedValue(makeUnit(state));
    renderPage();

    const button = await screen.findByRole('button', { name: 'Quarantine' });
    if (expectedEnabled) {
      expect(button).toBeEnabled();
    } else {
      expect(button).toBeDisabled();
    }
  });
});
