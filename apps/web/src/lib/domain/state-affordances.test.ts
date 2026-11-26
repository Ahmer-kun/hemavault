import { describe, expect, it } from 'vitest';
import {
  allowedDonationTargets,
  allowedUnitTransitions,
  canMoveUnit,
  isDonationTerminal,
} from './state-affordances';

describe('operator state affordances', () => {
  it('offers only valid unit actions and no terminal actions', () => {
    expect(allowedUnitTransitions('QUARANTINED')).toEqual(['AVAILABLE', 'DISCARDED', 'RECALLED']);
    expect(allowedUnitTransitions('EXPIRED')).toEqual([]);
    expect(canMoveUnit('QUARANTINED', 'AVAILABLE')).toBe(true);
    expect(canMoveUnit('EXPIRED', 'AVAILABLE')).toBe(false);
    expect(canMoveUnit('AVAILABLE', 'AVAILABLE')).toBe(false);
  });

  it('offers only valid donation actions', () => {
    expect(allowedDonationTargets('SCHEDULED')).toContain('CHECKED_IN');
    expect(allowedDonationTargets('CHECKED_IN')).toContain('COLLECTED');
    expect(allowedDonationTargets('RELEASED')).toEqual(['COMPLETED']);
    expect(isDonationTerminal('REJECTED')).toBe(true);
    expect(isDonationTerminal('COLLECTED')).toBe(false);
  });
});
