import { describe, expect, it } from 'vitest';
import {
  buildDonationMetrics,
  computeDonationMetrics,
  computeDonationTrends,
  startOfUtcIsoWeek,
} from './donation.metrics';

describe('donation metrics', () => {
  it('sums recorded volumes and ignores null volumes in the average', () => {
    const metrics = computeDonationMetrics([
      { state: 'RELEASED', volumeMl: 450, bloodGroup: 'O_POSITIVE' },
      { state: 'RELEASED', volumeMl: 350, bloodGroup: 'O_POSITIVE' },
      { state: 'REJECTED', volumeMl: null, bloodGroup: 'A_NEGATIVE' },
      { state: 'COLLECTED', volumeMl: null, bloodGroup: null },
    ]);

    expect(metrics.totalDonations).toBe(4);
    expect(metrics.totalVolumeMl).toBe(800);
    expect(metrics.donationsWithVolume).toBe(2);
    expect(metrics.averageVolumeMl).toBe(400);
    expect(metrics.releasedCount).toBe(2);
    expect(metrics.rejectedCount).toBe(1);
    expect(metrics.completedCount).toBe(0);
    expect(metrics.collectionRate).toBeCloseTo(2 / 3);
    expect(metrics.byState).toEqual({
      RELEASED: 2,
      REJECTED: 1,
      COLLECTED: 1,
    });
    expect(metrics.byBloodGroup).toEqual({ O_POSITIVE: 2, A_NEGATIVE: 1 });
  });

  it('returns zeroed rates for an empty dataset', () => {
    const metrics = buildDonationMetrics({
      totalDonations: 0,
      totalVolumeMl: 0,
      donationsWithVolume: 0,
      byState: {},
      byBloodGroup: {},
    });
    expect(metrics.averageVolumeMl).toBe(0);
    expect(metrics.collectionRate).toBe(0);
    expect(metrics.totalDonations).toBe(0);
  });

  it('computes Monday-based UTC ISO week starts', () => {
    expect(startOfUtcIsoWeek(new Date('2026-03-01T23:00:00.000Z')).toISOString()).toBe(
      '2026-02-23T00:00:00.000Z',
    );
    expect(startOfUtcIsoWeek(new Date('2026-03-02T00:00:00.000Z')).toISOString()).toBe(
      '2026-03-02T00:00:00.000Z',
    );
  });

  it('groups trends by week, sums volumes, sorts, and respects the range', () => {
    const trends = computeDonationTrends(
      [
        { createdAt: new Date('2026-03-02T10:00:00.000Z'), volumeMl: 450 },
        { createdAt: new Date('2026-03-04T10:00:00.000Z'), volumeMl: 350 },
        { createdAt: new Date('2026-02-24T10:00:00.000Z'), volumeMl: null },
        { createdAt: new Date('2026-01-01T10:00:00.000Z'), volumeMl: 999 },
      ],
      {
        start: new Date('2026-02-01T00:00:00.000Z'),
        end: new Date('2026-03-31T23:59:59.999Z'),
      },
    );

    expect(trends).toEqual([
      { weekStart: '2026-02-23', donations: 1, volumeMl: 0 },
      { weekStart: '2026-03-02', donations: 2, volumeMl: 800 },
    ]);
  });
});
