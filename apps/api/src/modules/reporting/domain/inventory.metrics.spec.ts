import { describe, expect, it } from 'vitest';
import {
  buildExpirationMetrics,
  computeExpirationMetrics,
  computeInventoryComponentBreakdown,
  computeInventoryStateCounts,
  inventoryStateCountsFromGroups,
} from './inventory.metrics';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('inventory metrics', () => {
  it('counts each unit exactly once by state and totals all states', () => {
    const counts = computeInventoryStateCounts([
      { state: 'AVAILABLE' },
      { state: 'AVAILABLE' },
      { state: 'QUARANTINED' },
      { state: 'IN_TRANSIT' },
      { state: 'RECEIVED' },
      { state: 'USED' },
    ]);

    expect(counts).toMatchObject({
      available: 2,
      quarantined: 1,
      inTransit: 1,
      other: 2,
      total: 6,
    });
    expect(
      counts.available +
        counts.quarantined +
        counts.reserved +
        counts.inTransit +
        counts.issued +
        counts.expired +
        counts.discarded +
        counts.recalled +
        counts.other,
    ).toBe(counts.total);
  });

  it('builds the same counts from grouped database rows', () => {
    const counts = inventoryStateCountsFromGroups([
      { state: 'AVAILABLE', count: 4 },
      { state: 'EXPIRED', count: 2 },
      { state: 'CLOSED', count: 1 },
    ]);
    expect(counts.available).toBe(4);
    expect(counts.expired).toBe(2);
    expect(counts.other).toBe(1);
    expect(counts.total).toBe(7);
  });

  it('groups component breakdown by type and omits unknown or empty types', () => {
    const rows = computeInventoryComponentBreakdown(
      [
        { componentTypeId: 'rbc', state: 'AVAILABLE', count: 3 },
        { componentTypeId: 'rbc', state: 'QUARANTINED', count: 1 },
        { componentTypeId: 'plasma', state: 'AVAILABLE', count: 2 },
        { componentTypeId: 'orphan', state: 'AVAILABLE', count: 9 },
      ],
      [
        { id: 'rbc', code: 'RBC', name: 'Red Blood Cells', category: 'RED_CELLS' },
        { id: 'plasma', code: 'PLASMA', name: 'Plasma', category: 'PLASMA' },
      ],
    );

    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      componentTypeId: 'plasma',
      available: 2,
      total: 2,
    });
    expect(rows[1]).toMatchObject({
      componentTypeId: 'rbc',
      available: 3,
      quarantined: 1,
      total: 4,
    });
  });

  it('returns an empty breakdown for an empty dataset', () => {
    expect(computeInventoryComponentBreakdown([], [])).toEqual([]);
  });

  it('counts expiring eligible units at the inclusive window boundary', () => {
    const now = new Date('2026-03-01T00:00:00.000Z');
    const cutoff = new Date(now.getTime() + 30 * DAY_MS);
    const metrics = computeExpirationMetrics(
      [
        { state: 'AVAILABLE', expiresAt: new Date(now.getTime() - DAY_MS) },
        { state: 'AVAILABLE', expiresAt: cutoff },
        { state: 'QUARANTINED', expiresAt: new Date(cutoff.getTime() + 1) },
        { state: 'EXPIRED', expiresAt: new Date(now.getTime() - 60 * DAY_MS) },
        { state: 'DISCARDED', expiresAt: now },
        { state: 'RECALLED', expiresAt: now },
        { state: 'ISSUED', expiresAt: now },
      ],
      { days: 30, now },
    );

    expect(metrics).toMatchObject({
      windowDays: 30,
      eligibleUnits: 3,
      expiringUnits: 2,
      terminalExpired: 1,
      terminalDiscarded: 1,
      terminalRecalled: 1,
    });
    expect(metrics.cutoff).toBe(cutoff.toISOString());
  });

  it('rejects nonsensical expiration windows', () => {
    expect(() =>
      buildExpirationMetrics(
        {
          eligibleUnits: 0,
          expiringUnits: 0,
          terminalExpired: 0,
          terminalDiscarded: 0,
          terminalRecalled: 0,
        },
        { days: -1 },
      ),
    ).toThrow(RangeError);
  });
});
