import { apiFetch } from './client';
import type { PageResult, TransferStatus, TransferView } from './types';

export function listTransfers(params: {
  status?: TransferStatus;
  limit?: number;
  offset?: number;
}) {
  return apiFetch<PageResult<TransferView>>('/transfers', { query: params });
}

export function getTransfer(transferId: string) {
  return apiFetch<TransferView>(`/transfers/${transferId}`);
}

export function createTransfer(input: {
  sourceFacilityId: string;
  destinationFacilityId: string;
  unitIds: string[];
  notes?: string;
}) {
  return apiFetch<{ transfer: TransferView; idempotent: boolean }>('/transfers', {
    method: 'POST',
    body: input,
  });
}

export function approveTransfer(transferId: string) {
  return apiFetch<{ transfer: TransferView; idempotent: boolean }>(
    `/transfers/${transferId}/approve`,
    { method: 'POST' },
  );
}

export function rejectTransfer(transferId: string, reason: string) {
  return apiFetch<{ transfer: TransferView; idempotent: boolean }>(
    `/transfers/${transferId}/reject`,
    { method: 'POST', body: { reason } },
  );
}

export function packTransfer(transferId: string) {
  return apiFetch<{ transfer: TransferView; idempotent: boolean }>(
    `/transfers/${transferId}/pack`,
    {
      method: 'POST',
    },
  );
}

export function dispatchTransfer(transferId: string) {
  return apiFetch<{ transfer: TransferView; idempotent: boolean }>(
    `/transfers/${transferId}/dispatch`,
    { method: 'POST' },
  );
}

export function receiveTransfer(transferId: string) {
  return apiFetch<{ transfer: TransferView; idempotent: boolean }>(
    `/transfers/${transferId}/receive`,
    { method: 'POST' },
  );
}

export function cancelTransfer(transferId: string, reason?: string) {
  return apiFetch<{ transfer: TransferView; idempotent: boolean }>(
    `/transfers/${transferId}/cancel`,
    { method: 'POST', body: reason ? { reason } : {} },
  );
}
