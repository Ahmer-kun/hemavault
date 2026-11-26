import type { MeView } from './api/types';

export interface FacilityOption {
  id: string;
  name: string;
  code: string;
  organizationName: string;
}

/**
 * Facilities the signed-in user can act within. Derived from facility
 * memberships; global administrators without memberships must choose a
 * facility from the facility list, which their permission already allows.
 */
export function membershipFacilities(me: MeView | null): FacilityOption[] {
  if (!me) return [];
  const seen = new Map<string, FacilityOption>();
  for (const membership of me.memberships) {
    if (membership.status !== 'ACTIVE') continue;
    if (!seen.has(membership.facilityId)) {
      seen.set(membership.facilityId, {
        id: membership.facilityId,
        name: membership.facilityName,
        code: membership.facilityCode,
        organizationName: membership.organizationName,
      });
    }
  }
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function primaryRoleLabel(me: MeView | null): string {
  if (!me) return 'Signed out';
  if (me.globalRoles.length > 0) return me.globalRoles.map(humanizeRole).join(', ');
  const roles = [
    ...new Set(me.memberships.filter((m) => m.status === 'ACTIVE').map((m) => m.role)),
  ];
  if (roles.length === 0) return 'No active role';
  return roles.map(humanizeRole).join(', ');
}

export function humanizeRole(role: string): string {
  return role
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
