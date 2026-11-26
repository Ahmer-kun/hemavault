import { Injectable } from '@nestjs/common';
import { IssuanceStatus, Prisma, UnitState } from '@prisma/client';
import { PrismaService } from '../../../common/database/prisma.service';
import type { ActorContext } from '../../rbac/domain/policy';
import { DateRangeError, normalizeDateRange, type DateRange } from '../domain/date-range';
import {
  buildDonationMetrics,
  computeDonationTrends,
  type DonationTrendPoint,
} from '../domain/donation.metrics';
import {
  buildExpirationMetrics,
  computeInventoryComponentBreakdown,
  inventoryStateCountsFromGroups,
  type ExpirationMetrics,
  type InventoryComponentRow,
  type InventoryStateCounts,
} from '../domain/inventory.metrics';
import {
  buildIssuanceMetrics,
  toIssuanceStatusKey,
  type IssuanceMetrics,
} from '../domain/issuance.metrics';
import {
  buildRequestMetrics,
  toRequestStatusKey,
  toRequestUrgencyKey,
  type RequestMetrics,
} from '../domain/request.metrics';
import {
  buildTransferMetrics,
  toTransferStatusKey,
  type TransferMetrics,
} from '../domain/transfer.metrics';
import {
  DEFAULT_EXPIRING_PAGE_SIZE,
  DEFAULT_EXPIRING_WINDOW_DAYS,
  MAX_EXPIRING_PAGE_SIZE,
  REPORT_READ_PERMISSION,
} from '../domain/reporting.constants';
import { invalidReportDateRangeError } from '../domain/reporting.errors';
import { ReportingScopeService, type ReportingScope } from './reporting-scope.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const EXPIRING_STATES = [UnitState.AVAILABLE, UnitState.QUARANTINED] as const;

export interface AnalyticsQuery {
  facilityId?: string;
  startDate?: string;
  endDate?: string;
}

export interface ExpiringQuery extends AnalyticsQuery {
  days?: number;
  limit?: number;
  offset?: number;
}

export interface InventorySnapshot {
  snapshotAt: string;
  states: InventoryStateCounts;
  /** Distinct units currently held by an active reservation claim. */
  activeReservationClaims: number;
  components: InventoryComponentRow[];
  expiration: ExpirationMetrics;
}

export interface DonationAnalytics {
  totalDonations: number;
  totalVolumeMl: number;
  donationsWithVolume: number;
  averageVolumeMl: number;
  releasedCount: number;
  rejectedCount: number;
  completedCount: number;
  collectionRate: number;
  byState: Record<string, number>;
  byBloodGroup: Record<string, number>;
  trends: DonationTrendPoint[];
}

export interface RequestAnalytics extends RequestMetrics {
  /** Null when no request in range has both submittedAt and approvedAt. */
  averageTimeToApprovalHours: number | null;
}

export interface FulfillmentAnalytics {
  issuances: IssuanceMetrics;
  transfers: TransferMetrics;
}

function assertFacilityIds(facilityIds: readonly string[] | null): string[] | null {
  if (facilityIds === null) {
    return null;
  }
  return [...facilityIds];
}

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ReportingScopeService,
  ) {}

  async summary(actor: ActorContext, query: AnalyticsQuery) {
    const scope = this.scope.resolve(actor, REPORT_READ_PERMISSION);
    const facilityIds = this.scope.facilityFilter(scope, query.facilityId);
    const range = this.range(query);

    const [inventory, donations, requests, fulfillment] = await Promise.all([
      this.inventorySnapshot(facilityIds),
      this.donationAnalytics(range, facilityIds),
      this.requestAnalytics(range, facilityIds),
      this.fulfillmentAnalytics(range, facilityIds),
    ]);

    return {
      generatedAt: new Date().toISOString(),
      range: this.rangeMeta(range),
      scope: this.describeScope(scope, facilityIds),
      inventory,
      donations,
      requests,
      fulfillment,
    };
  }

  async inventory(actor: ActorContext, query: AnalyticsQuery) {
    const scope = this.scope.resolve(actor, REPORT_READ_PERMISSION);
    const facilityIds = this.scope.facilityFilter(scope, query.facilityId);
    const snapshot = await this.inventorySnapshot(facilityIds);
    return {
      generatedAt: new Date().toISOString(),
      scope: this.describeScope(scope, facilityIds),
      ...snapshot,
    };
  }

  async donations(actor: ActorContext, query: AnalyticsQuery) {
    const scope = this.scope.resolve(actor, REPORT_READ_PERMISSION);
    const facilityIds = this.scope.facilityFilter(scope, query.facilityId);
    const range = this.range(query);
    const data = await this.donationAnalytics(range, facilityIds);
    return {
      range: this.rangeMeta(range),
      scope: this.describeScope(scope, facilityIds),
      ...data,
    };
  }

  async requests(actor: ActorContext, query: AnalyticsQuery) {
    const scope = this.scope.resolve(actor, REPORT_READ_PERMISSION);
    const facilityIds = this.scope.facilityFilter(scope, query.facilityId);
    const range = this.range(query);
    const data = await this.requestAnalytics(range, facilityIds);
    return {
      range: this.rangeMeta(range),
      scope: this.describeScope(scope, facilityIds),
      ...data,
    };
  }

  async fulfillment(actor: ActorContext, query: AnalyticsQuery) {
    const scope = this.scope.resolve(actor, REPORT_READ_PERMISSION);
    const facilityIds = this.scope.facilityFilter(scope, query.facilityId);
    const range = this.range(query);
    const data = await this.fulfillmentAnalytics(range, facilityIds);
    return {
      range: this.rangeMeta(range),
      scope: this.describeScope(scope, facilityIds),
      ...data,
    };
  }

  async expiring(actor: ActorContext, query: ExpiringQuery) {
    const scope = this.scope.resolve(actor, REPORT_READ_PERMISSION);
    const facilityIds = this.scope.facilityFilter(scope, query.facilityId);

    const now = new Date();
    const days = Math.min(Math.max(query.days ?? DEFAULT_EXPIRING_WINDOW_DAYS, 0), 365);
    const limit = Math.min(
      Math.max(query.limit ?? DEFAULT_EXPIRING_PAGE_SIZE, 1),
      MAX_EXPIRING_PAGE_SIZE,
    );
    const offset = Math.max(query.offset ?? 0, 0);
    const cutoff = new Date(now.getTime() + days * DAY_MS);

    const where: Prisma.BloodComponentUnitWhereInput = {
      state: { in: [...EXPIRING_STATES] },
      expiresAt: { lte: cutoff },
      ...(facilityIds ? { facilityId: { in: assertFacilityIds(facilityIds) ?? [] } } : {}),
    };

    const [total, rows] = await Promise.all([
      this.prisma.bloodComponentUnit.count({ where }),
      this.prisma.bloodComponentUnit.findMany({
        where,
        orderBy: [{ expiresAt: 'asc' }, { id: 'asc' }],
        skip: offset,
        take: limit,
        select: {
          id: true,
          publicCode: true,
          bloodGroup: true,
          state: true,
          collectionAt: true,
          expiresAt: true,
          componentType: { select: { code: true, name: true, category: true } },
          facility: { select: { id: true, code: true, name: true } },
        },
      }),
    ]);

    return {
      generatedAt: now.toISOString(),
      scope: this.describeScope(scope, facilityIds),
      window: { days, cutoff: cutoff.toISOString() },
      pagination: {
        total,
        limit,
        offset,
        hasMore: offset + rows.length < total,
      },
      items: rows,
    };
  }

  private async inventorySnapshot(
    facilityIds: readonly string[] | null,
  ): Promise<InventorySnapshot> {
    const now = new Date();
    const scopeWhere: Prisma.BloodComponentUnitWhereInput = facilityIds
      ? { facilityId: { in: assertFacilityIds(facilityIds) ?? [] } }
      : {};
    const eligibleWhere: Prisma.BloodComponentUnitWhereInput = {
      ...scopeWhere,
      state: { in: [...EXPIRING_STATES] },
    };
    const cutoff = new Date(now.getTime() + DEFAULT_EXPIRING_WINDOW_DAYS * DAY_MS);

    const [
      stateGroups,
      componentGroups,
      reservationClaims,
      eligibleUnits,
      expiringUnits,
      terminalExpired,
      terminalDiscarded,
      terminalRecalled,
    ] = await Promise.all([
      this.prisma.bloodComponentUnit.groupBy({
        by: ['state'],
        where: scopeWhere,
        _count: { _all: true },
      }),
      this.prisma.bloodComponentUnit.groupBy({
        by: ['componentTypeId', 'state'],
        where: scopeWhere,
        _count: { _all: true },
      }),
      this.prisma.reservationItem.groupBy({
        by: ['unitId'],
        where: {
          isActive: true,
          ...(facilityIds
            ? { unit: { facilityId: { in: assertFacilityIds(facilityIds) ?? [] } } }
            : {}),
        },
      }),
      this.prisma.bloodComponentUnit.count({ where: eligibleWhere }),
      this.prisma.bloodComponentUnit.count({
        where: { ...eligibleWhere, expiresAt: { lte: cutoff } },
      }),
      this.prisma.bloodComponentUnit.count({
        where: { ...scopeWhere, state: UnitState.EXPIRED },
      }),
      this.prisma.bloodComponentUnit.count({
        where: { ...scopeWhere, state: UnitState.DISCARDED },
      }),
      this.prisma.bloodComponentUnit.count({
        where: { ...scopeWhere, state: UnitState.RECALLED },
      }),
    ]);

    const componentTypeIds = Array.from(
      new Set(componentGroups.map((group) => group.componentTypeId)),
    );
    const componentTypes =
      componentTypeIds.length > 0
        ? await this.prisma.componentType.findMany({
            where: { id: { in: componentTypeIds } },
            select: { id: true, code: true, name: true, category: true },
          })
        : [];

    return {
      snapshotAt: now.toISOString(),
      states: inventoryStateCountsFromGroups(
        stateGroups.map((group) => ({
          state: group.state,
          count: group._count._all,
        })),
      ),
      activeReservationClaims: reservationClaims.length,
      components: computeInventoryComponentBreakdown(
        componentGroups.map((group) => ({
          componentTypeId: group.componentTypeId,
          state: group.state,
          count: group._count._all,
        })),
        componentTypes,
      ),
      expiration: buildExpirationMetrics(
        {
          eligibleUnits,
          expiringUnits,
          terminalExpired,
          terminalDiscarded,
          terminalRecalled,
        },
        { days: DEFAULT_EXPIRING_WINDOW_DAYS, now },
      ),
    };
  }

  private async donationAnalytics(
    range: DateRange,
    facilityIds: readonly string[] | null,
  ): Promise<DonationAnalytics> {
    const where: Prisma.DonationWhereInput = {
      createdAt: { gte: range.start, lte: range.end },
      ...(facilityIds ? { facilityId: { in: assertFacilityIds(facilityIds) ?? [] } } : {}),
    };

    const [total, volume, withVolume, stateGroups, bloodGroupGroups, trendRows] = await Promise.all(
      [
        this.prisma.donation.count({ where }),
        this.prisma.donation.aggregate({ where, _sum: { volumeMl: true } }),
        this.prisma.donation.count({ where: { ...where, volumeMl: { not: null } } }),
        this.prisma.donation.groupBy({
          by: ['state'],
          where,
          _count: { _all: true },
        }),
        this.prisma.donation.groupBy({
          by: ['bloodGroup'],
          where,
          _count: { _all: true },
        }),
        this.prisma.donation.findMany({
          where,
          orderBy: { createdAt: 'asc' },
          select: { createdAt: true, volumeMl: true },
        }),
      ],
    );

    const byState: Record<string, number> = {};
    for (const group of stateGroups) {
      byState[group.state] = group._count._all;
    }
    const byBloodGroup: Record<string, number> = {};
    for (const group of bloodGroupGroups) {
      if (group.bloodGroup) {
        byBloodGroup[group.bloodGroup] = group._count._all;
      }
    }

    const metrics = buildDonationMetrics({
      totalDonations: total,
      totalVolumeMl: volume._sum.volumeMl ?? 0,
      donationsWithVolume: withVolume,
      byState,
      byBloodGroup,
    });

    return {
      ...metrics,
      trends: computeDonationTrends(trendRows, range),
    };
  }

  private async requestAnalytics(
    range: DateRange,
    facilityIds: readonly string[] | null,
  ): Promise<RequestAnalytics> {
    const where: Prisma.BloodRequestWhereInput = {
      createdAt: { gte: range.start, lte: range.end },
      ...(facilityIds ? { facilityId: { in: assertFacilityIds(facilityIds) ?? [] } } : {}),
    };

    const facilityClause =
      facilityIds && facilityIds.length > 0
        ? Prisma.sql`AND "facilityId" IN (${Prisma.join(assertFacilityIds(facilityIds) ?? [])})`
        : Prisma.sql``;

    const [statusGroups, urgencyGroups, escalated, timingRows] = await Promise.all([
      this.prisma.bloodRequest.groupBy({
        by: ['status'],
        where,
        _count: { _all: true },
      }),
      this.prisma.bloodRequest.groupBy({
        by: ['urgency'],
        where,
        _count: { _all: true },
      }),
      this.prisma.bloodRequest.count({
        where: { ...where, emergencyEscalatedAt: { not: null } },
      }),
      this.prisma.$queryRaw<{ averageHours: number | null }[]>(Prisma.sql`
        SELECT AVG(EXTRACT(EPOCH FROM ("approvedAt" - "submittedAt")) / 3600.0)::double precision AS "averageHours"
        FROM "BloodRequest"
        WHERE "createdAt" >= ${range.start}
          AND "createdAt" <= ${range.end}
          AND "submittedAt" IS NOT NULL
          AND "approvedAt" IS NOT NULL
          ${facilityClause}
      `),
    ]);

    const byStatus: Record<string, number> = {};
    for (const group of statusGroups) {
      const key = toRequestStatusKey(group.status);
      if (key) {
        byStatus[key] = group._count._all;
      }
    }
    const byUrgency: Record<string, number> = {};
    for (const group of urgencyGroups) {
      const key = toRequestUrgencyKey(group.urgency);
      if (key) {
        byUrgency[key] = group._count._all;
      }
    }

    const metrics = buildRequestMetrics({
      byStatus,
      byUrgency,
      emergencyEscalations: escalated,
    });

    const rawAverage = timingRows[0]?.averageHours ?? null;
    return {
      ...metrics,
      averageTimeToApprovalHours:
        rawAverage === null ? null : Math.round(Number(rawAverage) * 100) / 100,
    };
  }

  private async fulfillmentAnalytics(
    range: DateRange,
    facilityIds: readonly string[] | null,
  ): Promise<FulfillmentAnalytics> {
    const issuanceWhere: Prisma.IssuanceWhereInput = {
      createdAt: { gte: range.start, lte: range.end },
      ...(facilityIds ? { facilityId: { in: assertFacilityIds(facilityIds) ?? [] } } : {}),
    };
    const transferIds = assertFacilityIds(facilityIds);
    const transferWhere: Prisma.TransferWhereInput = {
      createdAt: { gte: range.start, lte: range.end },
      ...(transferIds
        ? {
            OR: [
              { sourceFacilityId: { in: transferIds } },
              { destinationFacilityId: { in: transferIds } },
            ],
          }
        : {}),
    };

    const [issuanceGroups, confirmedUnits, cancelledUnits, confirmedItemRows, transferGroups] =
      await Promise.all([
        this.prisma.issuance.groupBy({
          by: ['status'],
          where: issuanceWhere,
          _count: { _all: true },
        }),
        this.prisma.issuanceItem.groupBy({
          by: ['unitId'],
          where: {
            issuance: {
              ...issuanceWhere,
              status: {
                in: [IssuanceStatus.CONFIRMED, IssuanceStatus.RECEIVED_BY_DESTINATION],
              },
            },
          },
        }),
        this.prisma.issuanceItem.groupBy({
          by: ['unitId'],
          where: { issuance: { ...issuanceWhere, status: IssuanceStatus.CANCELLED } },
        }),
        this.prisma.issuanceItem.count({
          where: {
            issuance: {
              ...issuanceWhere,
              status: {
                in: [IssuanceStatus.CONFIRMED, IssuanceStatus.RECEIVED_BY_DESTINATION],
              },
            },
          },
        }),
        this.prisma.transfer.groupBy({
          by: ['status'],
          where: transferWhere,
          _count: { _all: true },
        }),
      ]);

    const byStatus: Record<string, number> = {};
    for (const group of issuanceGroups) {
      const key = toIssuanceStatusKey(group.status);
      if (key) {
        byStatus[key] = group._count._all;
      }
    }

    const transferByStatus: Record<string, number> = {};
    for (const group of transferGroups) {
      const key = toTransferStatusKey(group.status);
      if (key) {
        transferByStatus[key] = group._count._all;
      }
    }

    return {
      issuances: buildIssuanceMetrics({
        byStatus,
        confirmedItemRows,
        confirmedDistinctUnits: confirmedUnits.length,
        cancelledDistinctUnits: cancelledUnits.length,
      }),
      transfers: buildTransferMetrics(transferByStatus),
    };
  }

  private range(query: AnalyticsQuery): DateRange {
    try {
      return normalizeDateRange(query.startDate, query.endDate);
    } catch (error) {
      if (error instanceof DateRangeError) {
        throw invalidReportDateRangeError(error.message);
      }
      throw error;
    }
  }

  private rangeMeta(range: DateRange): { start: string; end: string } {
    return { start: range.start.toISOString(), end: range.end.toISOString() };
  }

  private describeScope(
    scope: ReportingScope,
    facilityIds: readonly string[] | null,
  ): { global: boolean; facilityIds: string[] | null } {
    return {
      global: scope.global,
      facilityIds: facilityIds ? [...facilityIds] : null,
    };
  }
}
