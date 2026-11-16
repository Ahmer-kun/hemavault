import { Controller, Get, Query, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../../auth/presentation/authenticated-request';
import type { ActorContext } from '../../rbac/domain/policy';
import { CurrentActor, RequireAnywhere } from '../../rbac/presentation/permissions.decorators';
import {
  ReportingService,
  type ReportExportContext,
  type ReportExportResult,
} from '../application/reporting.service';
import { ReportQueryDto } from '../dto/report-query.dto';

function ctx(req: AuthenticatedRequest): ReportExportContext {
  return {
    requestId: req.requestId,
    ipAddress: req.ip ?? null,
    userAgent: (req.headers?.['user-agent'] as string) ?? null,
  };
}

@ApiTags('reports')
@ApiBearerAuth()
@Controller('api/v1/reports')
@Throttle({ default: { limit: 30, ttl: 60_000 } })
export class ReportsController {
  constructor(private readonly reporting: ReportingService) {}

  @Get('donations')
  @RequireAnywhere('report.export')
  @ApiProduces('text/csv')
  @ApiOperation({ summary: 'Export donations as CSV (PII-minimised).' })
  async donations(
    @CurrentActor() actor: ActorContext,
    @Query() query: ReportQueryDto,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    const result = await this.reporting.exportDonations(
      actor,
      { facilityId: query.facilityId, startDate: query.startDate, endDate: query.endDate },
      ctx(req),
    );
    return sendCsv(res, result);
  }

  @Get('inventory')
  @RequireAnywhere('report.export')
  @ApiProduces('text/csv')
  @ApiOperation({ summary: 'Export inventory units as CSV (PII-minimised).' })
  async inventory(
    @CurrentActor() actor: ActorContext,
    @Query() query: ReportQueryDto,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    const result = await this.reporting.exportInventory(
      actor,
      { facilityId: query.facilityId, startDate: query.startDate, endDate: query.endDate },
      ctx(req),
    );
    return sendCsv(res, result);
  }

  @Get('requests')
  @RequireAnywhere('report.export')
  @ApiProduces('text/csv')
  @ApiOperation({ summary: 'Export blood requests as CSV (no patient identifiers).' })
  async requests(
    @CurrentActor() actor: ActorContext,
    @Query() query: ReportQueryDto,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    const result = await this.reporting.exportRequests(
      actor,
      { facilityId: query.facilityId, startDate: query.startDate, endDate: query.endDate },
      ctx(req),
    );
    return sendCsv(res, result);
  }

  @Get('issuances')
  @RequireAnywhere('report.export')
  @ApiProduces('text/csv')
  @ApiOperation({ summary: 'Export issuances as CSV (no destination or patient notes).' })
  async issuances(
    @CurrentActor() actor: ActorContext,
    @Query() query: ReportQueryDto,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    const result = await this.reporting.exportIssuances(
      actor,
      { facilityId: query.facilityId, startDate: query.startDate, endDate: query.endDate },
      ctx(req),
    );
    return sendCsv(res, result);
  }

  @Get('transfers')
  @RequireAnywhere('report.export')
  @ApiProduces('text/csv')
  @ApiOperation({ summary: 'Export inter-facility transfers as CSV (no free-text notes).' })
  async transfers(
    @CurrentActor() actor: ActorContext,
    @Query() query: ReportQueryDto,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    const result = await this.reporting.exportTransfers(
      actor,
      { facilityId: query.facilityId, startDate: query.startDate, endDate: query.endDate },
      ctx(req),
    );
    return sendCsv(res, result);
  }
}

function sendCsv(res: Response, result: ReportExportResult): string {
  res.setHeader('Content-Type', result.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${result.fileName}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Report-Row-Count', String(result.rowCount));
  return result.csv;
}
