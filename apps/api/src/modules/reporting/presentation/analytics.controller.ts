import { Controller, Get, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedRequest } from '../../auth/presentation/authenticated-request';
import type { ActorContext } from '../../rbac/domain/policy';
import { CurrentActor, RequireAnywhere } from '../../rbac/presentation/permissions.decorators';
import { AnalyticsService } from '../application/analytics.service';
import { ExpiringQueryDto, ReportQueryDto } from '../dto/report-query.dto';

interface Envelope<T> {
  data: T;
  meta: { requestId: string };
}

@ApiTags('analytics')
@ApiBearerAuth()
@Controller('api/v1/analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('summary')
  @RequireAnywhere('report.read')
  @ApiOperation({ summary: 'Operational analytics summary (read-only, scoped).' })
  async summary(
    @CurrentActor() actor: ActorContext,
    @Query() query: ReportQueryDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<Envelope<unknown>> {
    const data = await this.analytics.summary(actor, {
      facilityId: query.facilityId,
      startDate: query.startDate,
      endDate: query.endDate,
    });
    return { data, meta: { requestId: req.requestId } };
  }

  @Get('inventory')
  @RequireAnywhere('report.read')
  @ApiOperation({ summary: 'Current inventory snapshot and component breakdown.' })
  async inventory(
    @CurrentActor() actor: ActorContext,
    @Query() query: ReportQueryDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<Envelope<unknown>> {
    const data = await this.analytics.inventory(actor, {
      facilityId: query.facilityId,
    });
    return { data, meta: { requestId: req.requestId } };
  }

  @Get('donations')
  @RequireAnywhere('report.read')
  @ApiOperation({ summary: 'Donation volumes, status distribution, and weekly trends.' })
  async donations(
    @CurrentActor() actor: ActorContext,
    @Query() query: ReportQueryDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<Envelope<unknown>> {
    const data = await this.analytics.donations(actor, {
      facilityId: query.facilityId,
      startDate: query.startDate,
      endDate: query.endDate,
    });
    return { data, meta: { requestId: req.requestId } };
  }

  @Get('requests')
  @RequireAnywhere('report.read')
  @ApiOperation({ summary: 'Request status, urgency, escalation, and approval-time metrics.' })
  async requests(
    @CurrentActor() actor: ActorContext,
    @Query() query: ReportQueryDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<Envelope<unknown>> {
    const data = await this.analytics.requests(actor, {
      facilityId: query.facilityId,
      startDate: query.startDate,
      endDate: query.endDate,
    });
    return { data, meta: { requestId: req.requestId } };
  }

  @Get('fulfillment')
  @RequireAnywhere('report.read')
  @ApiOperation({ summary: 'Issuance and transfer fulfillment metrics.' })
  async fulfillment(
    @CurrentActor() actor: ActorContext,
    @Query() query: ReportQueryDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<Envelope<unknown>> {
    const data = await this.analytics.fulfillment(actor, {
      facilityId: query.facilityId,
      startDate: query.startDate,
      endDate: query.endDate,
    });
    return { data, meta: { requestId: req.requestId } };
  }

  @Get('expiring')
  @RequireAnywhere('report.read')
  @ApiOperation({ summary: 'Units expiring within a bounded window (paginated).' })
  async expiring(
    @CurrentActor() actor: ActorContext,
    @Query() query: ExpiringQueryDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<Envelope<unknown>> {
    const data = await this.analytics.expiring(actor, {
      facilityId: query.facilityId,
      days: query.days,
      limit: query.limit,
      offset: query.offset,
    });
    return { data, meta: { requestId: req.requestId } };
  }
}
