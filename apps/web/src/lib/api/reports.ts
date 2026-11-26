import { apiDownload, apiFetch, type DownloadResult } from './client';
import type {
  AnalyticsSummary,
  DonationAnalytics,
  ExpiringResult,
  FulfillmentAnalytics,
  InventoryAnalytics,
  ReportKind,
  RequestAnalytics,
} from './types';

export interface ReportQuery {
  facilityId?: string;
  startDate?: string;
  endDate?: string;
}

export function fetchAnalyticsSummary(query: ReportQuery) {
  return apiFetch<AnalyticsSummary>('/analytics/summary', { query: { ...query } });
}

export function fetchInventoryAnalytics(query: Pick<ReportQuery, 'facilityId'>) {
  return apiFetch<InventoryAnalytics>('/analytics/inventory', { query: { ...query } });
}

export function fetchDonationAnalytics(query: ReportQuery) {
  return apiFetch<DonationAnalytics>('/analytics/donations', { query: { ...query } });
}

export function fetchRequestAnalytics(query: ReportQuery) {
  return apiFetch<RequestAnalytics>('/analytics/requests', { query: { ...query } });
}

export function fetchFulfillmentAnalytics(query: ReportQuery) {
  return apiFetch<FulfillmentAnalytics>('/analytics/fulfillment', { query: { ...query } });
}

export function fetchExpiring(
  query: ReportQuery & { days?: number; limit?: number; offset?: number },
) {
  return apiFetch<ExpiringResult>('/analytics/expiring', { query: { ...query } });
}

export function downloadReport(kind: ReportKind, query: ReportQuery): Promise<DownloadResult> {
  return apiDownload(`/reports/${kind}`, { ...query });
}
