import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { MAX_EXPIRING_PAGE_SIZE, MAX_EXPIRING_WINDOW_DAYS } from '../domain/reporting.constants';

/**
 * Shared read-only report filters.
 *
 * `startDate`/`endDate` are validated as ISO-8601 in the domain layer so that
 * invalid values produce a structured `REPORT_DATE_RANGE_INVALID` error
 * instead of a generic validation message.
 */
export class ReportQueryDto {
  @IsOptional()
  @IsUUID()
  facilityId?: string;

  @IsOptional()
  @IsString()
  startDate?: string;

  @IsOptional()
  @IsString()
  endDate?: string;
}

export class ExpiringQueryDto extends ReportQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_EXPIRING_WINDOW_DAYS)
  days?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_EXPIRING_PAGE_SIZE)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;
}
