import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/database/prisma.service';
import type { ActorContext } from '../../rbac/domain/policy';
import { reportForbiddenError, reportScopeNotFoundError } from '../domain/reporting.errors';

export interface ReportingScope {
  /** Global actors see every facility and are not restricted by membership. */
  readonly global: boolean;
  /** `null` means "all facilities"; otherwise the allow-listed facility ids. */
  readonly facilityIds: readonly string[] | null;
}

/**
 * Resolves the set of facilities an actor may report on for a given permission.
 *
 * Reporting is intentionally permission-driven rather than role-driven: any
 * facility where the actor holds the required report permission is in scope.
 * A global grant widens the scope to every facility.
 */
@Injectable()
export class ReportingScopeService {
  constructor(private readonly prisma: PrismaService) {}

  resolve(actor: ActorContext, permission: string): ReportingScope {
    if (actor.globalPermissions.has(permission)) {
      return { global: true, facilityIds: null };
    }

    const facilityIds: string[] = [];
    for (const [facilityId, permissions] of actor.facilityPermissions) {
      if (permissions.has(permission)) {
        facilityIds.push(facilityId);
      }
    }

    if (facilityIds.length === 0) {
      throw reportForbiddenError();
    }

    facilityIds.sort();
    return { global: false, facilityIds };
  }

  /**
   * Turn an optional `facilityId` filter into a concrete id list.
   *
   * Returns `null` for an unrestricted actor with no filter. Requesting a
   * facility outside the actor's scope is masked as `404`.
   */
  facilityFilter(scope: ReportingScope, requestedFacilityId?: string): readonly string[] | null {
    if (!requestedFacilityId) {
      return scope.facilityIds;
    }

    if (!scope.global && !scope.facilityIds?.includes(requestedFacilityId)) {
      throw reportScopeNotFoundError();
    }

    return [requestedFacilityId];
  }

  /** Best-effort organization lookup used only for audit attribution. */
  async organizationIdForFacility(facilityId: string | undefined): Promise<string | null> {
    if (!facilityId) {
      return null;
    }
    const facility = await this.prisma.facility.findUnique({
      where: { id: facilityId },
      select: { organizationId: true },
    });
    return facility?.organizationId ?? null;
  }
}
