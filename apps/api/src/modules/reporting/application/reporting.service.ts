import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../../../common/audit/audit.service';
import { PrismaService } from '../../../common/database/prisma.service';
import type { ActorContext } from '../../rbac/domain/policy';
import { assertWithinExportLimit, buildCsv, ExportLimitError, type CsvCell } from '../domain/csv';
import { DateRangeError, normalizeDateRange, type DateRange } from '../domain/date-range';
import {
  MAX_EXPORT_ROWS,
  REPORT_EXPORT_ACTION,
  REPORT_EXPORT_PERMISSION,
} from '../domain/reporting.constants';
import { invalidReportDateRangeError, reportExportTooLargeError } from '../domain/reporting.errors';
import { ReportingScopeService } from './reporting-scope.service';

export interface ReportExportQuery {
  facilityId?: string;
  startDate?: string;
  endDate?: string;
}

export interface ReportExportContext {
  requestId: string;
  ipAddress: string | null;
  userAgent: string | null;
}

export interface ReportExportResult {
  fileName: string;
  contentType: string;
  csv: string;
  rowCount: number;
}

interface ExportScope {
  facilityIds: readonly string[] | null;
  range: DateRange;
}

function toIds(facilityIds: readonly string[] | null): string[] | undefined {
  return facilityIds === null ? undefined : [...facilityIds];
}

@Injectable()
export class ReportingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ReportingScopeService,
    private readonly audit: AuditService,
  ) {}

  async exportDonations(
    actor: ActorContext,
    query: ReportExportQuery,
    ctx: ReportExportContext,
  ): Promise<ReportExportResult> {
    const exportScope = this.prepare(actor, query);
    const rows = await this.prisma.donation.findMany({
      where: {
        createdAt: { gte: exportScope.range.start, lte: exportScope.range.end },
        ...(exportScope.facilityIds
          ? { facilityId: { in: toIds(exportScope.facilityIds) ?? [] } }
          : {}),
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: MAX_EXPORT_ROWS + 1,
      select: {
        publicCode: true,
        state: true,
        bloodGroup: true,
        volumeMl: true,
        collectedAt: true,
        createdAt: true,
        facility: { select: { code: true } },
      },
    });

    const headers = [
      'donation_code',
      'state',
      'blood_group',
      'volume_ml',
      'collected_at',
      'created_at',
      'facility_code',
    ];
    const csvRows: CsvCell[][] = rows.map((row) => [
      row.publicCode,
      row.state,
      row.bloodGroup,
      row.volumeMl,
      row.collectedAt,
      row.createdAt,
      row.facility.code,
    ]);

    return this.finalize('donations', headers, csvRows, query, ctx, exportScope, actor.userId);
  }

  async exportInventory(
    actor: ActorContext,
    query: ReportExportQuery,
    ctx: ReportExportContext,
  ): Promise<ReportExportResult> {
    const exportScope = this.prepare(actor, query);
    const rows = await this.prisma.bloodComponentUnit.findMany({
      where: {
        createdAt: { gte: exportScope.range.start, lte: exportScope.range.end },
        ...(exportScope.facilityIds
          ? { facilityId: { in: toIds(exportScope.facilityIds) ?? [] } }
          : {}),
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: MAX_EXPORT_ROWS + 1,
      select: {
        publicCode: true,
        bloodGroup: true,
        state: true,
        volumeMl: true,
        collectionAt: true,
        expiresAt: true,
        createdAt: true,
        componentType: { select: { code: true, name: true } },
        facility: { select: { code: true } },
      },
    });

    const headers = [
      'unit_code',
      'component_code',
      'component_name',
      'blood_group',
      'state',
      'volume_ml',
      'collected_at',
      'expires_at',
      'created_at',
      'facility_code',
    ];
    const csvRows: CsvCell[][] = rows.map((row) => [
      row.publicCode,
      row.componentType.code,
      row.componentType.name,
      row.bloodGroup,
      row.state,
      row.volumeMl,
      row.collectionAt,
      row.expiresAt,
      row.createdAt,
      row.facility.code,
    ]);

    return this.finalize('inventory', headers, csvRows, query, ctx, exportScope, actor.userId);
  }

  async exportRequests(
    actor: ActorContext,
    query: ReportExportQuery,
    ctx: ReportExportContext,
  ): Promise<ReportExportResult> {
    const exportScope = this.prepare(actor, query);
    const rows = await this.prisma.bloodRequest.findMany({
      where: {
        createdAt: { gte: exportScope.range.start, lte: exportScope.range.end },
        ...(exportScope.facilityIds
          ? { facilityId: { in: toIds(exportScope.facilityIds) ?? [] } }
          : {}),
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: MAX_EXPORT_ROWS + 1,
      select: {
        publicCode: true,
        status: true,
        urgency: true,
        requiredByAt: true,
        createdAt: true,
        fulfilledAt: true,
        facility: { select: { code: true } },
        lines: {
          select: {
            quantityRequested: true,
            quantityReserved: true,
            quantityIssued: true,
          },
        },
      },
    });

    const headers = [
      'request_code',
      'status',
      'urgency',
      'units_requested',
      'units_reserved',
      'units_issued',
      'required_by_at',
      'created_at',
      'fulfilled_at',
      'facility_code',
    ];
    const csvRows: CsvCell[][] = rows.map((row) => [
      row.publicCode,
      row.status,
      row.urgency,
      row.lines.reduce((total, line) => total + line.quantityRequested, 0),
      row.lines.reduce((total, line) => total + line.quantityReserved, 0),
      row.lines.reduce((total, line) => total + line.quantityIssued, 0),
      row.requiredByAt,
      row.createdAt,
      row.fulfilledAt,
      row.facility.code,
    ]);

    return this.finalize('requests', headers, csvRows, query, ctx, exportScope, actor.userId);
  }

  async exportIssuances(
    actor: ActorContext,
    query: ReportExportQuery,
    ctx: ReportExportContext,
  ): Promise<ReportExportResult> {
    const exportScope = this.prepare(actor, query);
    const rows = await this.prisma.issuance.findMany({
      where: {
        createdAt: { gte: exportScope.range.start, lte: exportScope.range.end },
        ...(exportScope.facilityIds
          ? { facilityId: { in: toIds(exportScope.facilityIds) ?? [] } }
          : {}),
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: MAX_EXPORT_ROWS + 1,
      select: {
        publicCode: true,
        status: true,
        createdAt: true,
        issuedAt: true,
        confirmedAt: true,
        cancelledAt: true,
        facility: { select: { code: true } },
        _count: { select: { items: true } },
      },
    });

    const headers = [
      'issuance_code',
      'status',
      'item_count',
      'created_at',
      'issued_at',
      'confirmed_at',
      'cancelled_at',
      'facility_code',
    ];
    const csvRows: CsvCell[][] = rows.map((row) => [
      row.publicCode,
      row.status,
      row._count.items,
      row.createdAt,
      row.issuedAt,
      row.confirmedAt,
      row.cancelledAt,
      row.facility.code,
    ]);

    return this.finalize('issuances', headers, csvRows, query, ctx, exportScope, actor.userId);
  }

  async exportTransfers(
    actor: ActorContext,
    query: ReportExportQuery,
    ctx: ReportExportContext,
  ): Promise<ReportExportResult> {
    const exportScope = this.prepare(actor, query);
    const facilityIds = toIds(exportScope.facilityIds);
    const where: Prisma.TransferWhereInput = {
      createdAt: { gte: exportScope.range.start, lte: exportScope.range.end },
      ...(facilityIds
        ? {
            OR: [
              { sourceFacilityId: { in: facilityIds } },
              { destinationFacilityId: { in: facilityIds } },
            ],
          }
        : {}),
    };

    const rows = await this.prisma.transfer.findMany({
      where,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: MAX_EXPORT_ROWS + 1,
      select: {
        publicCode: true,
        status: true,
        createdAt: true,
        requestedAt: true,
        dispatchedAt: true,
        receivedAt: true,
        sourceFacility: { select: { code: true } },
        destinationFacility: { select: { code: true } },
        _count: { select: { items: true } },
      },
    });

    const headers = [
      'transfer_code',
      'status',
      'item_count',
      'source_facility_code',
      'destination_facility_code',
      'requested_at',
      'dispatched_at',
      'received_at',
      'created_at',
    ];
    const csvRows: CsvCell[][] = rows.map((row) => [
      row.publicCode,
      row.status,
      row._count.items,
      row.sourceFacility.code,
      row.destinationFacility.code,
      row.requestedAt,
      row.dispatchedAt,
      row.receivedAt,
      row.createdAt,
    ]);

    return this.finalize('transfers', headers, csvRows, query, ctx, exportScope, actor.userId);
  }

  private prepare(actor: ActorContext, query: ReportExportQuery): ExportScope {
    const scope = this.scope.resolve(actor, REPORT_EXPORT_PERMISSION);
    const facilityIds = this.scope.facilityFilter(scope, query.facilityId);
    let range: DateRange;
    try {
      range = normalizeDateRange(query.startDate, query.endDate);
    } catch (error) {
      if (error instanceof DateRangeError) {
        throw invalidReportDateRangeError(error.message);
      }
      throw error;
    }
    return { facilityIds, range };
  }

  private async finalize(
    dataset: string,
    headers: readonly string[],
    rows: readonly CsvCell[][],
    query: ReportExportQuery,
    ctx: ReportExportContext,
    exportScope: ExportScope,
    actorUserId: string,
  ): Promise<ReportExportResult> {
    try {
      assertWithinExportLimit(rows.length);
    } catch (error) {
      if (error instanceof ExportLimitError) {
        throw reportExportTooLargeError(error.maxRows);
      }
      throw error;
    }

    const csv = buildCsv(headers, rows);
    const organizationId = await this.scope.organizationIdForFacility(query.facilityId);

    await this.audit.record({
      actorUserId,
      action: REPORT_EXPORT_ACTION,
      targetType: 'Report',
      targetId: null,
      organizationId,
      facilityId: query.facilityId ?? null,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: {
        dataset,
        rowCount: rows.length,
        startDate: exportScope.range.start.toISOString(),
        endDate: exportScope.range.end.toISOString(),
      },
    });

    return {
      fileName: `${dataset}-report-${utcDateStamp()}.csv`,
      contentType: 'text/csv; charset=utf-8',
      csv,
      rowCount: rows.length,
    };
  }
}

function utcDateStamp(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10).replace(/-/g, '');
}
