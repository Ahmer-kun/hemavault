import { describe, expect, it } from 'vitest';
import {
  buildRequestMetrics,
  computeRequestMetrics,
  emptyRequestStatusCounts,
  toRequestStatusKey,
  toRequestUrgencyKey,
} from './request.metrics';

describe('request metrics', () => {
  it('zero-fills every status and urgency bucket', () => {
    const metrics = buildRequestMetrics({
      byStatus: {},
      byUrgency: {},
      emergencyEscalations: 0,
    });
    expect(Object.keys(metrics.byStatus).sort()).toEqual(
      [
        'approved',
        'cancelled',
        'draft',
        'expired',
        'fulfilled',
        'partiallyFulfilled',
        'rejected',
        'reserved',
        'submitted',
        'underReview',
      ].sort(),
    );
    expect(Object.values(metrics.byStatus).every((value) => value === 0)).toBe(true);
    expect(metrics.byUrgency).toEqual({
      normal: 0,
      urgent: 0,
      emergency: 0,
      critical: 0,
    });
    expect(metrics.totalRequests).toBe(0);
    expect(metrics.pending).toBe(0);
  });

  it('counts status, urgency, and emergency escalation without double counting', () => {
    const escalatedAt = new Date('2026-03-01T00:00:00.000Z');
    const metrics = computeRequestMetrics([
      { status: 'UNDER_REVIEW', urgency: 'URGENT', emergencyEscalatedAt: null },
      { status: 'APPROVED', urgency: 'EMERGENCY', emergencyEscalatedAt: escalatedAt },
      { status: 'FULFILLED', urgency: 'NORMAL' },
      { status: 'PARTIALLY_FULFILLED', urgency: 'CRITICAL' },
      { status: 'CANCELLED', urgency: 'NORMAL' },
    ]);

    expect(metrics.totalRequests).toBe(5);
    expect(metrics.byStatus.underReview).toBe(1);
    expect(metrics.byStatus.approved).toBe(1);
    expect(metrics.byStatus.fulfilled).toBe(1);
    expect(metrics.byStatus.partiallyFulfilled).toBe(1);
    expect(metrics.byStatus.cancelled).toBe(1);
    expect(metrics.pending).toBe(2);
    expect(metrics.fulfilled).toBe(1);
    expect(metrics.partiallyFulfilled).toBe(1);
    expect(metrics.cancelled).toBe(1);
    expect(metrics.byUrgency).toEqual({
      normal: 2,
      urgent: 1,
      emergency: 1,
      critical: 1,
    });
    expect(metrics.emergencyEscalations).toBe(1);
  });

  it('maps persisted enum values to reporting keys and rejects unknown values', () => {
    expect(toRequestStatusKey('PARTIALLY_FULFILLED')).toBe('partiallyFulfilled');
    expect(toRequestStatusKey('SOMETHING_NEW')).toBeNull();
    expect(toRequestUrgencyKey('CRITICAL')).toBe('critical');
    expect(toRequestUrgencyKey('SOMETHING_NEW')).toBeNull();
  });

  it('returns independent zero-filled objects', () => {
    const first = emptyRequestStatusCounts();
    first.draft = 5;
    expect(emptyRequestStatusCounts().draft).toBe(0);
  });
});
