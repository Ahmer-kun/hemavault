import { HttpStatus } from '@nestjs/common';
import { AppHttpException } from '../../../common/errors/app-http.exception';
import { MAX_EXPORT_ROWS } from './reporting.constants';

/**
 * Out-of-scope facility requests are masked as 404 so that a facility-scoped
 * actor cannot probe whether a facility exists in another organization.
 */
export function reportScopeNotFoundError(): AppHttpException {
  return new AppHttpException(
    HttpStatus.NOT_FOUND,
    'REPORT_SCOPE_NOT_FOUND',
    'The requested report scope was not found.',
  );
}

/** Defence in depth: the guard already blocks actors with no report permission. */
export function reportForbiddenError(): AppHttpException {
  return new AppHttpException(
    HttpStatus.FORBIDDEN,
    'FORBIDDEN',
    'You do not have permission to perform this action.',
  );
}

export function invalidReportDateRangeError(message: string): AppHttpException {
  return new AppHttpException(HttpStatus.BAD_REQUEST, 'REPORT_DATE_RANGE_INVALID', message);
}

export function reportExportTooLargeError(maxRows: number = MAX_EXPORT_ROWS): AppHttpException {
  return new AppHttpException(
    HttpStatus.UNPROCESSABLE_ENTITY,
    'REPORT_EXPORT_TOO_LARGE',
    `The requested export exceeds the maximum of ${maxRows} rows. Narrow the date range or filter by facility.`,
  );
}
