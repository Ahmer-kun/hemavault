import { describe, expect, it } from 'vitest';
import type { PrismaService } from '../../../common/database/prisma.service';
import type { ActorContext } from '../../rbac/domain/policy';
import { ReportingScopeService } from './reporting-scope.service';

function actor(
  globalPermissions: string[] = [],
  facilityPermissions: Record<string, string[]> = {},
): ActorContext {
  const map = new Map<string, ReadonlySet<string>>();
  for (const [facilityId, permissions] of Object.entries(facilityPermissions)) {
    map.set(facilityId, new Set(permissions));
  }
  return {
    userId: 'user-1',
    sessionId: 'session-1',
    globalPermissions: new Set(globalPermissions),
    facilityPermissions: map,
  };
}

function service(): ReportingScopeService {
  return new ReportingScopeService({} as PrismaService);
}

function statusOf(fn: () => unknown): number | undefined {
  try {
    fn();
    return undefined;
  } catch (error) {
    return (error as { getStatus?: () => number }).getStatus?.();
  }
}

describe('ReportingScopeService', () => {
  it('gives global report permission an unrestricted scope', () => {
    const scope = service().resolve(actor(['report.read', 'report.export']), 'report.read');
    expect(scope).toEqual({ global: true, facilityIds: null });
  });

  it('limits facility scopes to facilities where the permission is held', () => {
    const scope = service().resolve(
      actor([], {
        'facility-b': ['report.read'],
        'facility-a': ['report.read', 'report.export'],
        'facility-c': ['inventory.read'],
      }),
      'report.read',
    );
    expect(scope).toEqual({
      global: false,
      facilityIds: ['facility-a', 'facility-b'],
    });
  });

  it('requires the specific permission for each operation', () => {
    const scopeService = service();
    const readOnlyActor = actor([], { 'facility-a': ['report.read'] });
    expect(scopeService.resolve(readOnlyActor, 'report.read').facilityIds).toEqual(['facility-a']);
    expect(statusOf(() => scopeService.resolve(readOnlyActor, 'report.export'))).toBe(403);
  });

  it('masks an out-of-scope facility filter as 404', () => {
    const scopeService = service();
    const scope = scopeService.resolve(actor([], { 'facility-a': ['report.read'] }), 'report.read');
    expect(scopeService.facilityFilter(scope)).toEqual(['facility-a']);
    expect(scopeService.facilityFilter(scope, 'facility-a')).toEqual(['facility-a']);
    expect(statusOf(() => scopeService.facilityFilter(scope, 'facility-z'))).toBe(404);
  });

  it('allows a global actor to filter to any single facility', () => {
    const scopeService = service();
    const scope = scopeService.resolve(actor(['report.read']), 'report.read');
    expect(scopeService.facilityFilter(scope, 'anything')).toEqual(['anything']);
  });
});
