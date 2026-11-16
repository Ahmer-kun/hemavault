import { Module } from '@nestjs/common';
import { AuditModule } from '../../common/audit/audit.module';
import { AnalyticsService } from './application/analytics.service';
import { ReportingScopeService } from './application/reporting-scope.service';
import { ReportingService } from './application/reporting.service';
import { AnalyticsController } from './presentation/analytics.controller';
import { ReportsController } from './presentation/reports.controller';

@Module({
  imports: [AuditModule],
  controllers: [AnalyticsController, ReportsController],
  providers: [ReportingScopeService, AnalyticsService, ReportingService],
  exports: [ReportingScopeService, AnalyticsService, ReportingService],
})
export class ReportingModule {}
