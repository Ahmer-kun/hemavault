/**
 * Phase 7 request metrics.
 *
 * Sources: `BloodRequest.status`, `BloodRequest.urgency`, and
 * `BloodRequest.emergencyEscalatedAt`. Each request appears in exactly one
 * status and one urgency bucket.
 */

export const REQUEST_STATUS_KEYS = [
  'draft',
  'submitted',
  'underReview',
  'approved',
  'reserved',
  'partiallyFulfilled',
  'fulfilled',
  'rejected',
  'cancelled',
  'expired',
] as const;

export type RequestStatusKey = (typeof REQUEST_STATUS_KEYS)[number];

export const REQUEST_URGENCY_KEYS = ['normal', 'urgent', 'emergency', 'critical'] as const;

export type RequestUrgencyKey = (typeof REQUEST_URGENCY_KEYS)[number];

export interface RequestMetrics {
  totalRequests: number;
  byStatus: Record<string, number>;
  byUrgency: Record<string, number>;
  emergencyEscalations: number;
  fulfilled: number;
  partiallyFulfilled: number;
  /** Requests still moving through the workflow (DRAFT..RESERVED). */
  pending: number;
  cancelled: number;
}

const STATUS_TO_KEY: Record<string, RequestStatusKey> = {
  DRAFT: 'draft',
  SUBMITTED: 'submitted',
  UNDER_REVIEW: 'underReview',
  APPROVED: 'approved',
  RESERVED: 'reserved',
  PARTIALLY_FULFILLED: 'partiallyFulfilled',
  FULFILLED: 'fulfilled',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
  EXPIRED: 'expired',
};

const URGENCY_TO_KEY: Record<string, RequestUrgencyKey> = {
  NORMAL: 'normal',
  URGENT: 'urgent',
  EMERGENCY: 'emergency',
  CRITICAL: 'critical',
};

const PENDING_STATUS_KEYS: readonly RequestStatusKey[] = [
  'draft',
  'submitted',
  'underReview',
  'approved',
  'reserved',
];

/** Map a persisted `BloodRequestStatus` value to its reporting key. */
export function toRequestStatusKey(status: string): RequestStatusKey | null {
  return STATUS_TO_KEY[status] ?? null;
}

/** Map a persisted `RequestUrgency` value to its reporting key. */
export function toRequestUrgencyKey(urgency: string): RequestUrgencyKey | null {
  return URGENCY_TO_KEY[urgency] ?? null;
}

export interface RequestMetricCounts {
  byStatus: Readonly<Record<string, number>>;
  byUrgency: Readonly<Record<string, number>>;
  emergencyEscalations: number;
}

export function emptyRequestStatusCounts(): Record<string, number> {
  return Object.fromEntries(REQUEST_STATUS_KEYS.map((key) => [key, 0]));
}

export function emptyRequestUrgencyCounts(): Record<string, number> {
  return Object.fromEntries(REQUEST_URGENCY_KEYS.map((key) => [key, 0]));
}

/** Finalize request metrics from grouped database counts. */
export function buildRequestMetrics(counts: RequestMetricCounts): RequestMetrics {
  const byStatus = emptyRequestStatusCounts();
  for (const [key, value] of Object.entries(counts.byStatus)) {
    byStatus[key] = value;
  }
  const byUrgency = emptyRequestUrgencyCounts();
  for (const [key, value] of Object.entries(counts.byUrgency)) {
    byUrgency[key] = value;
  }

  const totalRequests = Object.values(byStatus).reduce((sum, value) => sum + value, 0);
  const pending = PENDING_STATUS_KEYS.reduce((sum, key) => sum + (byStatus[key] ?? 0), 0);

  return {
    totalRequests,
    byStatus,
    byUrgency,
    emergencyEscalations: counts.emergencyEscalations,
    fulfilled: byStatus.fulfilled ?? 0,
    partiallyFulfilled: byStatus.partiallyFulfilled ?? 0,
    pending,
    cancelled: byStatus.cancelled ?? 0,
  };
}

/** Compute request metrics from request rows. */
export function computeRequestMetrics(
  requests: readonly { status: string; urgency: string; emergencyEscalatedAt?: Date | null }[],
): RequestMetrics {
  const byStatus: Record<string, number> = emptyRequestStatusCounts();
  const byUrgency: Record<string, number> = emptyRequestUrgencyCounts();
  let emergencyEscalations = 0;

  for (const request of requests) {
    const statusKey = STATUS_TO_KEY[request.status];
    if (statusKey) {
      byStatus[statusKey] = (byStatus[statusKey] ?? 0) + 1;
    }
    const urgencyKey = URGENCY_TO_KEY[request.urgency];
    if (urgencyKey) {
      byUrgency[urgencyKey] = (byUrgency[urgencyKey] ?? 0) + 1;
    }
    if (request.emergencyEscalatedAt) {
      emergencyEscalations += 1;
    }
  }

  return buildRequestMetrics({ byStatus, byUrgency, emergencyEscalations });
}
