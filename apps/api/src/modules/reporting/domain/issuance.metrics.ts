/**
 * Phase 7 issuance metrics.
 *
 * Sources: `Issuance.status` and `IssuanceItem.unitId`. Unit counts are
 * de-duplicated so a repeated item reference cannot inflate fulfillment.
 * `IssuanceStatus` has CREATED, CONFIRMED, RECEIVED_BY_DESTINATION, and CANCELLED.
 * Received issuances remain counted as confirmed units (ADR-059).
 */

export const ISSUANCE_STATUS_KEYS = [
  'created',
  'confirmed',
  'receivedByDestination',
  'cancelled',
] as const;

export type IssuanceStatusKey = (typeof ISSUANCE_STATUS_KEYS)[number];

export interface IssuanceMetrics {
  totalIssuances: number;
  byStatus: Record<string, number>;
  /** Distinct units across CONFIRMED issuances. */
  confirmedUnits: number;
  /** Distinct units across CANCELLED issuances (never counted as issued). */
  cancelledUnits: number;
  /** Item rows minus distinct units across CONFIRMED issuances; should be 0. */
  duplicateUnitReferences: number;
  /** confirmed / total, or 0 when there are no issuances. */
  confirmationRate: number;
}

export interface IssuanceItemRow {
  /** Optional because aggregate queries may only return counts. */
  unitId?: string;
}

export interface IssuanceRow {
  status: string;
  items?: readonly IssuanceItemRow[];
}

const STATUS_TO_KEY: Record<string, IssuanceStatusKey> = {
  CREATED: 'created',
  CONFIRMED: 'confirmed',
  RECEIVED_BY_DESTINATION: 'receivedByDestination',
  CANCELLED: 'cancelled',
};

/** Map a persisted `IssuanceStatus` value to its reporting key. */
export function toIssuanceStatusKey(status: string): IssuanceStatusKey | null {
  return STATUS_TO_KEY[status] ?? null;
}

export function emptyIssuanceStatusCounts(): Record<string, number> {
  return Object.fromEntries(ISSUANCE_STATUS_KEYS.map((key) => [key, 0]));
}

export interface IssuanceMetricCounts {
  byStatus: Readonly<Record<string, number>>;
  confirmedItemRows: number;
  confirmedDistinctUnits: number;
  cancelledDistinctUnits: number;
}

/** Finalize issuance metrics from grouped counts and distinct-unit counts. */
export function buildIssuanceMetrics(counts: IssuanceMetricCounts): IssuanceMetrics {
  const byStatus = emptyIssuanceStatusCounts();
  for (const [key, value] of Object.entries(counts.byStatus)) {
    byStatus[key] = value;
  }
  const totalIssuances = Object.values(byStatus).reduce((sum, value) => sum + value, 0);
  const confirmed = (byStatus.confirmed ?? 0) + (byStatus.receivedByDestination ?? 0);

  return {
    totalIssuances,
    byStatus,
    confirmedUnits: counts.confirmedDistinctUnits,
    cancelledUnits: counts.cancelledDistinctUnits,
    duplicateUnitReferences: Math.max(0, counts.confirmedItemRows - counts.confirmedDistinctUnits),
    confirmationRate: totalIssuances > 0 ? confirmed / totalIssuances : 0,
  };
}

/** Compute issuance metrics from issuance rows with their items. */
export function computeIssuanceMetrics(issuances: readonly IssuanceRow[]): IssuanceMetrics {
  const byStatus: Record<string, number> = emptyIssuanceStatusCounts();
  const confirmedUnits = new Set<string>();
  const cancelledUnits = new Set<string>();
  let confirmedItemRows = 0;

  for (const issuance of issuances) {
    const key = STATUS_TO_KEY[issuance.status];
    if (key) {
      byStatus[key] = (byStatus[key] ?? 0) + 1;
    }

    for (const item of issuance.items ?? []) {
      if (!item.unitId) {
        continue;
      }
      if (issuance.status === 'CONFIRMED' || issuance.status === 'RECEIVED_BY_DESTINATION') {
        confirmedItemRows += 1;
        confirmedUnits.add(item.unitId);
      } else if (issuance.status === 'CANCELLED') {
        cancelledUnits.add(item.unitId);
      }
    }
  }

  return buildIssuanceMetrics({
    byStatus,
    confirmedItemRows,
    confirmedDistinctUnits: confirmedUnits.size,
    cancelledDistinctUnits: cancelledUnits.size,
  });
}
