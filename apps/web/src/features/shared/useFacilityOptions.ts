import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { listFacilities } from '../../lib/api/admin';
import { membershipFacilities } from '../../lib/session';
import type { MeView } from '../../lib/api/types';
import { useAuth } from '../auth/useAuth';

export interface FacilityOption {
  id: string;
  name: string;
  code: string;
  organizationName: string | null;
}

/**
 * Facility choices for forms. Facility memberships are always included. Users who
 * can read the facility directory additionally see facilities they are not a
 * member of (platform administrators); the server still authorises the action.
 */
export function useFacilityOptions(): {
  options: FacilityOption[];
  isLoading: boolean;
  isError: boolean;
} {
  const { me, can } = useAuth();
  const memberships = useMemo(() => membershipFacilities(me as MeView | null), [me]);
  const canListAll = can('facility.read');

  const facilities = useQuery({
    queryKey: ['facilities', 'options'],
    queryFn: () => listFacilities({ limit: 100 }),
    enabled: canListAll,
    staleTime: 60_000,
  });

  const options = useMemo(() => {
    const merged = new Map<string, FacilityOption>();
    for (const facility of memberships) {
      merged.set(facility.id, {
        id: facility.id,
        name: facility.name,
        code: facility.code,
        organizationName: facility.organizationName,
      });
    }
    for (const facility of facilities.data?.items ?? []) {
      if (!merged.has(facility.id)) {
        merged.set(facility.id, {
          id: facility.id,
          name: facility.name,
          code: facility.code,
          organizationName: facility.organization?.name ?? null,
        });
      }
    }
    return [...merged.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [memberships, facilities.data]);

  return {
    options,
    isLoading: canListAll && facilities.isPending,
    isError: canListAll && facilities.isError,
  };
}

export function facilityLabel(option: FacilityOption): string {
  return `${option.name} (${option.code})`;
}
