import { apiFetch } from './client';
import type {
  ComponentTypeView,
  InventoryMovement,
  InventoryUnit,
  StorageLocationView,
  UnitState,
} from './types';

export interface InventorySummaryRow {
  state: UnitState;
  _count: { state: number };
}

export function listUnits(params: { facilityId?: string } = {}) {
  return apiFetch<InventoryUnit[]>('/inventory/units', { query: params });
}

export function getUnit(unitId: string) {
  return apiFetch<InventoryUnit>(`/inventory/units/${unitId}`);
}

export function listUnitMovements(unitId: string) {
  return apiFetch<InventoryMovement[]>(`/inventory/units/${unitId}/movements`);
}

export function inventorySummary() {
  return apiFetch<InventorySummaryRow[]>('/inventory/summary');
}

export function expiringUnits(days: number) {
  return apiFetch<InventoryUnit[]>('/inventory/expiring', { query: { days } });
}

export function listComponentTypes() {
  return apiFetch<ComponentTypeView[]>('/inventory/component-types');
}

export function listStorageLocations(facilityId: string) {
  return apiFetch<StorageLocationView[]>('/inventory/storage-locations', {
    query: { facilityId },
  });
}

export function moveUnit(
  unitId: string,
  input: { toState: UnitState; movementType?: string; reason?: string },
) {
  return apiFetch<unknown>(`/inventory/units/${unitId}/move`, { method: 'POST', body: input });
}

export function quarantineUnit(unitId: string) {
  return apiFetch<unknown>(`/inventory/units/${unitId}/quarantine`, { method: 'POST' });
}

export function discardUnit(unitId: string, reason: string) {
  return apiFetch<unknown>(`/inventory/units/${unitId}/discard`, {
    method: 'POST',
    body: { reason },
  });
}

export function reconcileUnit(input: { unitId: string; toState: UnitState; reason: string }) {
  return apiFetch<unknown>('/inventory/reconcile', { method: 'POST', body: input });
}
