import type { DonationState, UnitState } from '../api/types';

const TERMINAL_UNIT_STATES: ReadonlySet<UnitState> = new Set<UnitState>([
  'EXPIRED',
  'DISCARDED',
  'RECALLED',
  'CLOSED',
  'USED',
]);

/**
 * Affordance mirror of `apps/api/src/modules/inventory/domain/unit-state-machine.ts`.
 * The server remains the only authority; this list prevents obviously invalid options
 * from being offered and is covered by tests against docs/STATE_MACHINES.md.
 */
const UNIT_TRANSITIONS: Record<UnitState, readonly UnitState[]> = {
  COLLECTED: ['QUARANTINED'],
  QUARANTINED: ['AVAILABLE', 'DISCARDED', 'RECALLED'],
  AVAILABLE: ['RESERVED', 'TRANSFER_PENDING', 'QUARANTINED', 'EXPIRED', 'DISCARDED', 'RECALLED'],
  RESERVED: ['AVAILABLE', 'ISSUED', 'TRANSFER_PENDING', 'EXPIRED', 'DISCARDED', 'RECALLED'],
  TRANSFER_PENDING: ['IN_TRANSIT', 'AVAILABLE'],
  IN_TRANSIT: ['RECEIVED'],
  RECEIVED: ['RECEIVED_BY_DESTINATION'],
  RECEIVED_BY_DESTINATION: ['CLOSED'],
  ISSUED: ['RECEIVED_BY_DESTINATION', 'USED', 'CLOSED'],
  EXPIRED: [],
  DISCARDED: [],
  RECALLED: [],
  CLOSED: [],
  USED: [],
};

export function allowedUnitTransitions(state: UnitState): readonly UnitState[] {
  if (TERMINAL_UNIT_STATES.has(state)) return [];
  return UNIT_TRANSITIONS[state] ?? [];
}

export function canMoveUnit(from: UnitState, to: UnitState): boolean {
  if (from === to) return false;
  return allowedUnitTransitions(from).includes(to);
}

const DONATION_NEXT: Record<DonationState, readonly string[]> = {
  SCHEDULED: ['CHECKED_IN', 'CANCELLED'],
  CHECKED_IN: ['COLLECTED'],
  COLLECTED: ['SCREENING'],
  SCREENING: ['QUARANTINED', 'REJECTED'],
  QUARANTINED: ['RELEASED', 'REJECTED'],
  RELEASED: ['COMPLETED'],
  REJECTED: [],
  CANCELLED: [],
  COMPLETED: [],
};

export function allowedDonationTargets(state: DonationState): readonly string[] {
  return DONATION_NEXT[state] ?? [];
}

export function isDonationTerminal(state: DonationState): boolean {
  return ['REJECTED', 'CANCELLED', 'COMPLETED'].includes(state);
}
