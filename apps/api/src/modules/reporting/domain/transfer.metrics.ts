/**
 * Phase 7 transfer metrics.
 *
 * Source: `Transfer.status`. Each transfer appears in exactly one status
 * bucket. `RECEIVED` is the only completed outcome; dispatched/transit work is
 * still in progress.
 */

export const TRANSFER_STATUS_KEYS = [
  'requested',
  'approved',
  'packed',
  'dispatched',
  'inTransit',
  'received',
  'rejected',
  'cancelled',
] as const;

export type TransferStatusKey = (typeof TRANSFER_STATUS_KEYS)[number];

export interface TransferMetrics {
  totalTransfers: number;
  byStatus: Record<string, number>;
  completedTransfers: number;
  inTransitTransfers: number;
  rejectedTransfers: number;
  cancelledTransfers: number;
}

const STATUS_TO_KEY: Record<string, TransferStatusKey> = {
  REQUESTED: 'requested',
  APPROVED: 'approved',
  PACKED: 'packed',
  DISPATCHED: 'dispatched',
  IN_TRANSIT: 'inTransit',
  RECEIVED: 'received',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
};

/** Map a persisted `TransferStatus` value to its reporting key. */
export function toTransferStatusKey(status: string): TransferStatusKey | null {
  return STATUS_TO_KEY[status] ?? null;
}

export function emptyTransferStatusCounts(): Record<string, number> {
  return Object.fromEntries(TRANSFER_STATUS_KEYS.map((key) => [key, 0]));
}

/** Finalize transfer metrics from grouped status counts. */
export function buildTransferMetrics(
  byStatusInput: Readonly<Record<string, number>>,
): TransferMetrics {
  const byStatus = emptyTransferStatusCounts();
  for (const [key, value] of Object.entries(byStatusInput)) {
    byStatus[key] = value;
  }

  return {
    totalTransfers: Object.values(byStatus).reduce((sum, value) => sum + value, 0),
    byStatus,
    completedTransfers: byStatus.received ?? 0,
    inTransitTransfers: byStatus.inTransit ?? 0,
    rejectedTransfers: byStatus.rejected ?? 0,
    cancelledTransfers: byStatus.cancelled ?? 0,
  };
}

/** Compute transfer metrics from transfer rows. */
export function computeTransferMetrics(transfers: readonly { status: string }[]): TransferMetrics {
  const byStatus: Record<string, number> = emptyTransferStatusCounts();
  for (const transfer of transfers) {
    const key = STATUS_TO_KEY[transfer.status];
    if (key) {
      byStatus[key] = (byStatus[key] ?? 0) + 1;
    }
  }
  return buildTransferMetrics(byStatus);
}
