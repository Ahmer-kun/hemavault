import { describe, expect, it } from 'vitest';
import {
  buildIssuanceMetrics,
  computeIssuanceMetrics,
  toIssuanceStatusKey,
} from './issuance.metrics';

describe('issuance metrics', () => {
  it('counts distinct confirmed units and never counts cancelled units as issued', () => {
    const metrics = computeIssuanceMetrics([
      {
        status: 'CONFIRMED',
        items: [{ unitId: 'u1' }, { unitId: 'u2' }],
      },
      {
        status: 'CONFIRMED',
        items: [{ unitId: 'u2' }, { unitId: 'u3' }],
      },
      {
        status: 'CANCELLED',
        items: [{ unitId: 'u4' }],
      },
      {
        status: 'CREATED',
        items: [{ unitId: 'u5' }],
      },
    ]);

    expect(metrics.totalIssuances).toBe(4);
    expect(metrics.byStatus).toEqual({
      created: 1,
      confirmed: 2,
      receivedByDestination: 0,
      cancelled: 1,
    });
    expect(metrics.confirmedUnits).toBe(3);
    expect(metrics.cancelledUnits).toBe(1);
    expect(metrics.duplicateUnitReferences).toBe(1);
    expect(metrics.confirmationRate).toBe(0.5);
  });

  it('handles issuances without items and empty input', () => {
    const metrics = buildIssuanceMetrics({
      byStatus: {},
      confirmedItemRows: 0,
      confirmedDistinctUnits: 0,
      cancelledDistinctUnits: 0,
    });
    expect(metrics.totalIssuances).toBe(0);
    expect(metrics.confirmationRate).toBe(0);
    expect(metrics.duplicateUnitReferences).toBe(0);
    expect(computeIssuanceMetrics([]).byStatus).toEqual({
      created: 0,
      confirmed: 0,
      receivedByDestination: 0,
      cancelled: 0,
    });
  });

  it('keeps received issuances in confirmed unit totals', () => {
    const metrics = computeIssuanceMetrics([
      {
        status: 'RECEIVED_BY_DESTINATION',
        items: [{ unitId: 'u1' }, { unitId: 'u1' }],
      },
    ]);
    expect(metrics.byStatus.receivedByDestination).toBe(1);
    expect(metrics.confirmedUnits).toBe(1);
    expect(metrics.confirmationRate).toBe(1);
  });

  it('maps persisted statuses to reporting keys', () => {
    expect(toIssuanceStatusKey('CONFIRMED')).toBe('confirmed');
    expect(toIssuanceStatusKey('RECEIVED_BY_DESTINATION')).toBe('receivedByDestination');
    expect(toIssuanceStatusKey('UNKNOWN')).toBeNull();
  });
});
