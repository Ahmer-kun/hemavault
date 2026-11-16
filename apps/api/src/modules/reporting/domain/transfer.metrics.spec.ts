import { describe, expect, it } from 'vitest';
import {
  buildTransferMetrics,
  computeTransferMetrics,
  toTransferStatusKey,
} from './transfer.metrics';

describe('transfer metrics', () => {
  it('counts each transfer in exactly one status bucket', () => {
    const metrics = computeTransferMetrics([
      { status: 'REQUESTED' },
      { status: 'APPROVED' },
      { status: 'IN_TRANSIT' },
      { status: 'RECEIVED' },
      { status: 'RECEIVED' },
      { status: 'REJECTED' },
      { status: 'CANCELLED' },
    ]);

    expect(metrics.totalTransfers).toBe(7);
    expect(metrics.byStatus).toEqual({
      requested: 1,
      approved: 1,
      packed: 0,
      dispatched: 0,
      inTransit: 1,
      received: 2,
      rejected: 1,
      cancelled: 1,
    });
    expect(metrics.completedTransfers).toBe(2);
    expect(metrics.inTransitTransfers).toBe(1);
    expect(metrics.rejectedTransfers).toBe(1);
    expect(metrics.cancelledTransfers).toBe(1);
  });

  it('zero-fills an empty dataset', () => {
    const metrics = buildTransferMetrics({});
    expect(metrics.totalTransfers).toBe(0);
    expect(Object.values(metrics.byStatus).every((value) => value === 0)).toBe(true);
  });

  it('maps persisted statuses to reporting keys', () => {
    expect(toTransferStatusKey('IN_TRANSIT')).toBe('inTransit');
    expect(toTransferStatusKey('UNKNOWN')).toBeNull();
  });
});
