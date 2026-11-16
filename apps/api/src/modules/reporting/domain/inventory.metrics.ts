/**
 * Phase 7 inventory and expiration metrics.
 *
 * Pure functions only: no I/O, no Prisma client. Every formula is traceable to
 * an authoritative `BloodComponentUnit`/`ComponentType` field. Each unit is
 * counted in exactly one state bucket, so state totals cannot double count.
 */

export const INVENTORY_STATE_KEYS = [
  'available',
  'quarantined',
  'reserved',
  'inTransit',
  'issued',
  'expired',
  'discarded',
  'recalled',
] as const;

export type InventoryStateKey = (typeof INVENTORY_STATE_KEYS)[number];

export interface InventoryStateCounts {
  available: number;
  quarantined: number;
  reserved: number;
  inTransit: number;
  issued: number;
  expired: number;
  discarded: number;
  recalled: number;
  /** States outside the eight reporting buckets (COLLECTED, RECEIVED, USED, ...). */
  other: number;
  /** Sum of every unit counted exactly once. */
  total: number;
}

export interface InventoryStateGroup {
  state: string;
  count: number;
}

export function emptyInventoryStateCounts(): InventoryStateCounts {
  return {
    available: 0,
    quarantined: 0,
    reserved: 0,
    inTransit: 0,
    issued: 0,
    expired: 0,
    discarded: 0,
    recalled: 0,
    other: 0,
    total: 0,
  };
}

const STATE_TO_KEY: Record<string, InventoryStateKey> = {
  AVAILABLE: 'available',
  QUARANTINED: 'quarantined',
  RESERVED: 'reserved',
  IN_TRANSIT: 'inTransit',
  ISSUED: 'issued',
  EXPIRED: 'expired',
  DISCARDED: 'discarded',
  RECALLED: 'recalled',
};

/** Count units by state from authoritative unit rows. */
export function computeInventoryStateCounts(
  units: readonly { state: string }[],
): InventoryStateCounts {
  const counts = emptyInventoryStateCounts();
  for (const unit of units) {
    const key = STATE_TO_KEY[unit.state];
    if (key) {
      counts[key] += 1;
    } else {
      counts.other += 1;
    }
    counts.total += 1;
  }
  return counts;
}

/** Count units by state from pre-aggregated database counts. */
export function inventoryStateCountsFromGroups(
  groups: readonly InventoryStateGroup[],
): InventoryStateCounts {
  const counts = emptyInventoryStateCounts();
  for (const group of groups) {
    const key = STATE_TO_KEY[group.state];
    if (key) {
      counts[key] += group.count;
    } else {
      counts.other += group.count;
    }
    counts.total += group.count;
  }
  return counts;
}

export interface ComponentTypeReference {
  id: string;
  code: string;
  name: string;
  category: string;
}

export interface InventoryComponentGroup {
  componentTypeId: string;
  state: string;
  count: number;
}

export interface InventoryComponentRow {
  componentTypeId: string;
  code: string;
  name: string;
  category: string;
  available: number;
  quarantined: number;
  reserved: number;
  inTransit: number;
  issued: number;
  expired: number;
  discarded: number;
  recalled: number;
  other: number;
  total: number;
}

/**
 * Build a component-type breakdown from grouped database counts. Component
 * types with no units are omitted so an empty dataset returns an empty array
 * rather than a page of zero rows.
 */
export function computeInventoryComponentBreakdown(
  groups: readonly InventoryComponentGroup[],
  componentTypes: readonly ComponentTypeReference[],
): InventoryComponentRow[] {
  const typeById = new Map(componentTypes.map((type) => [type.id, type]));
  const rowByType = new Map<string, InventoryComponentRow>();

  for (const group of groups) {
    const type = typeById.get(group.componentTypeId);
    if (!type) {
      continue;
    }
    let row = rowByType.get(group.componentTypeId);
    if (!row) {
      row = {
        componentTypeId: type.id,
        code: type.code,
        name: type.name,
        category: type.category,
        available: 0,
        quarantined: 0,
        reserved: 0,
        inTransit: 0,
        issued: 0,
        expired: 0,
        discarded: 0,
        recalled: 0,
        other: 0,
        total: 0,
      };
      rowByType.set(group.componentTypeId, row);
    }

    const key = STATE_TO_KEY[group.state];
    if (key) {
      row[key] += group.count;
    } else {
      row.other += group.count;
    }
    row.total += group.count;
  }

  return Array.from(rowByType.values()).sort(
    (left, right) =>
      left.category.localeCompare(right.category) ||
      left.name.localeCompare(right.name) ||
      left.code.localeCompare(right.code),
  );
}

export interface ExpirationMetricInputs {
  eligibleUnits: number;
  expiringUnits: number;
  terminalExpired: number;
  terminalDiscarded: number;
  terminalRecalled: number;
}

export interface ExpirationMetrics extends ExpirationMetricInputs {
  windowDays: number;
  cutoff: string;
}

function assertWindowDays(days: number): void {
  if (!Number.isInteger(days) || days < 0 || days > 3650) {
    throw new RangeError('Expiration window must be an integer between 0 and 3650 days.');
  }
}

/**
 * Finalize expiration metrics from database counts. This is a deterministic
 * lookup against `expiresAt`, not a statistical forecast.
 */
export function buildExpirationMetrics(
  inputs: ExpirationMetricInputs,
  options: { days?: number; now?: Date } = {},
): ExpirationMetrics {
  const days = options.days ?? 30;
  const now = options.now ?? new Date();
  assertWindowDays(days);
  const cutoff = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  return {
    windowDays: days,
    cutoff: cutoff.toISOString(),
    eligibleUnits: inputs.eligibleUnits,
    expiringUnits: inputs.expiringUnits,
    terminalExpired: inputs.terminalExpired,
    terminalDiscarded: inputs.terminalDiscarded,
    terminalRecalled: inputs.terminalRecalled,
  };
}

/**
 * Compute expiration metrics from unit rows. Only AVAILABLE and QUARANTINED
 * units are eligible; units already in a terminal state are reported
 * separately. `expiresAt` is the authoritative field.
 */
export function computeExpirationMetrics(
  units: readonly { state: string; expiresAt: Date | null }[],
  options: { days?: number; now?: Date } = {},
): ExpirationMetrics {
  const days = options.days ?? 30;
  const now = options.now ?? new Date();
  assertWindowDays(days);
  const cutoff = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

  let eligibleUnits = 0;
  let expiringUnits = 0;
  let terminalExpired = 0;
  let terminalDiscarded = 0;
  let terminalRecalled = 0;

  for (const unit of units) {
    if (unit.state === 'EXPIRED') {
      terminalExpired += 1;
      continue;
    }
    if (unit.state === 'DISCARDED') {
      terminalDiscarded += 1;
      continue;
    }
    if (unit.state === 'RECALLED') {
      terminalRecalled += 1;
      continue;
    }
    if (unit.state === 'AVAILABLE' || unit.state === 'QUARANTINED') {
      eligibleUnits += 1;
      if (unit.expiresAt && unit.expiresAt.getTime() <= cutoff.getTime()) {
        expiringUnits += 1;
      }
    }
  }

  return buildExpirationMetrics(
    { eligibleUnits, expiringUnits, terminalExpired, terminalDiscarded, terminalRecalled },
    { days, now },
  );
}
