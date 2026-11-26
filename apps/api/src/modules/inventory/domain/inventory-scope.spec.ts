import { describe, expect, it } from 'vitest';
import { inventoryReadScope } from './inventory-scope';
import type { ActorContext } from '../../rbac/domain/policy';

function actor(global: string[], facilities: Record<string, string[]>): ActorContext {
  return {
    userId: 'user-1',
    sessionId: 'session-1',
    globalPermissions: new Set(global),
    facilityPermissions: new Map(
      Object.entries(facilities).map(([facilityId, permissions]) => [
        facilityId,
        new Set(permissions),
      ]),
    ),
  };
}

describe('inventoryReadScope', () => {
  it('returns null for a global inventory reader', () => {
    expect(
      inventoryReadScope(actor(['inventory.read'], { 'facility-a': ['inventory.read'] })),
    ).toBeNull();
  });

  it('returns only facilities where the actor holds inventory.read', () => {
    const scope = inventoryReadScope(
      actor([], {
        'facility-a': ['inventory.read'],
        'facility-b': ['request.read'],
        'facility-c': ['inventory.read'],
      }),
    );
    expect(scope?.sort()).toEqual(['facility-a', 'facility-c']);
  });

  it('returns an empty scope when no facility grants inventory.read', () => {
    expect(inventoryReadScope(actor([], { 'facility-a': ['request.read'] }))).toEqual([]);
  });

  it('does not treat an unrelated global permission as inventory access', () => {
    expect(inventoryReadScope(actor(['report.read'], {}))).toEqual([]);
  });
});
