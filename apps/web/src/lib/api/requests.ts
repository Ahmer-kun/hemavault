import { apiFetch } from './client';
import type {
  IssuanceView,
  MatchingResult,
  PageResult,
  RequestStatus,
  RequestUrgency,
  RequestView,
  ReservationView,
} from './types';

export function listRequests(params: {
  status?: RequestStatus;
  urgency?: RequestUrgency;
  limit?: number;
  offset?: number;
}) {
  return apiFetch<PageResult<RequestView>>('/requests', { query: params });
}

export function getRequest(requestId: string) {
  return apiFetch<RequestView>(`/requests/${requestId}`);
}

export interface RequestLineInput {
  componentTypeId: string;
  bloodGroupRequired?: string;
  quantityRequested: number;
  notes?: string;
}

export interface CreateRequestInput {
  facilityId: string;
  urgency?: RequestUrgency;
  requiredByAt?: string;
  patientReferenceCode?: string;
  operationalNotes?: string;
  lines: RequestLineInput[];
}

export function createRequest(input: CreateRequestInput) {
  return apiFetch<RequestView>('/requests', { method: 'POST', body: input });
}

export interface UpdateRequestInput {
  urgency?: RequestUrgency;
  requiredByAt?: string;
  patientReferenceCode?: string;
  operationalNotes?: string;
  lines?: RequestLineInput[];
}

export function updateRequest(requestId: string, input: UpdateRequestInput) {
  return apiFetch<RequestView>(`/requests/${requestId}`, { method: 'PATCH', body: input });
}

export function submitRequest(requestId: string) {
  return apiFetch<RequestView>(`/requests/${requestId}/submit`, { method: 'POST' });
}

export function approveRequest(requestId: string) {
  return apiFetch<RequestView>(`/requests/${requestId}/approve`, { method: 'POST' });
}

export function rejectRequest(requestId: string, reason: string) {
  return apiFetch<RequestView>(`/requests/${requestId}/reject`, {
    method: 'POST',
    body: { reason },
  });
}

export function cancelRequest(requestId: string, reason?: string) {
  return apiFetch<RequestView>(`/requests/${requestId}/cancel`, {
    method: 'POST',
    body: reason ? { reason } : {},
  });
}

export function getRequestMatches(requestId: string, limitPerLine?: number) {
  return apiFetch<MatchingResult>(`/requests/${requestId}/matches`, {
    query: { limitPerLine },
  });
}

export function listReservations(requestId: string) {
  return apiFetch<ReservationView[]>(`/requests/${requestId}/reservations`);
}

export function createReservation(
  requestId: string,
  items: Array<{ unitId: string; requestLineId: string }>,
) {
  return apiFetch<{ reservation: ReservationView; idempotent: boolean }>(
    `/requests/${requestId}/reservations`,
    { method: 'POST', body: { items } },
  );
}

export function getReservation(reservationId: string) {
  return apiFetch<ReservationView>(`/reservations/${reservationId}`);
}

export function releaseReservation(reservationId: string, reason?: string) {
  return apiFetch<ReservationView>(`/reservations/${reservationId}/release`, {
    method: 'POST',
    body: reason ? { reason } : {},
  });
}

export function cancelReservation(reservationId: string, reason?: string) {
  return apiFetch<ReservationView>(`/reservations/${reservationId}/cancel`, {
    method: 'POST',
    body: reason ? { reason } : {},
  });
}

export function confirmReservation(reservationId: string) {
  return apiFetch<ReservationView>(`/reservations/${reservationId}/confirm`, { method: 'POST' });
}

export function listIssuances(requestId: string) {
  return apiFetch<IssuanceView[]>(`/requests/${requestId}/issuances`);
}

export function getIssuance(issuanceId: string) {
  return apiFetch<IssuanceView>(`/issuances/${issuanceId}`);
}

export interface CreateIssuanceMetadata {
  destinationFacilityId?: string;
  destinationReference?: string;
  idempotencyKey?: string;
}

export function createIssuance(
  requestId: string,
  reservationItemIds: string[],
  metadata: CreateIssuanceMetadata = {},
) {
  return apiFetch<{ issuance: IssuanceView; idempotent: boolean }>(
    `/requests/${requestId}/issuances`,
    {
      method: 'POST',
      body: {
        items: reservationItemIds.map((reservationItemId) => ({ reservationItemId })),
        ...metadata,
      },
    },
  );
}

export function confirmIssuance(issuanceId: string) {
  return apiFetch<{ issuance: IssuanceView; idempotent: boolean }>(
    `/issuances/${issuanceId}/confirm`,
    { method: 'POST' },
  );
}

export function receiveIssuance(
  issuanceId: string,
  input: { receiptReference?: string; idempotencyKey?: string } = {},
) {
  return apiFetch<{ issuance: IssuanceView; idempotent: boolean }>(
    `/issuances/${issuanceId}/receive`,
    { method: 'POST', body: input },
  );
}

export function cancelIssuance(issuanceId: string, reason?: string) {
  return apiFetch<{ issuance: IssuanceView; idempotent: boolean }>(
    `/issuances/${issuanceId}/cancel`,
    { method: 'POST', body: reason ? { reason } : {} },
  );
}
