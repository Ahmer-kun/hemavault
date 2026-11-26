import { apiFetch } from './client';
import type { DeferralView, DonorDonationView, DonorProfileView, PageResult } from './types';

export function listDonors(params: { search?: string; limit?: number; offset?: number }) {
  return apiFetch<PageResult<DonorProfileView>>('/donors', { query: params });
}

export function getDonor(donorId: string) {
  return apiFetch<DonorProfileView>(`/donors/${donorId}`);
}

export function listDonorDonations(donorId: string, params: { limit?: number; offset?: number }) {
  return apiFetch<{ items: DonorDonationView[]; total: number }>(`/donors/${donorId}/donations`, {
    query: params,
  });
}

export function listDonorDeferrals(donorId: string) {
  return apiFetch<DeferralView[]>(`/donors/${donorId}/deferrals`);
}

export function updateDonor(
  donorId: string,
  input: { name?: string; dateOfBirth?: string | null; bloodGroup?: string | null },
) {
  return apiFetch<DonorProfileView>(`/donors/${donorId}`, { method: 'PATCH', body: input });
}

export function createDeferral(
  donorId: string,
  input: { reasonCode: string; reasonNote?: string; expiresAt?: string },
) {
  return apiFetch<DeferralView>(`/donors/${donorId}/deferrals`, { method: 'POST', body: input });
}

export function resolveDeferral(donorId: string, deferralId: string, resolutionNote?: string) {
  return apiFetch<DeferralView>(`/donors/${donorId}/deferrals/${deferralId}/resolve`, {
    method: 'POST',
    body: resolutionNote ? { resolutionNote } : {},
  });
}

export function getMyDonorProfile() {
  return apiFetch<DonorProfileView>('/donors/me');
}

export function updateMyDonorProfile(input: {
  name?: string;
  dateOfBirth?: string | null;
  bloodGroup?: string | null;
}) {
  return apiFetch<DonorProfileView>('/donors/me', { method: 'PATCH', body: input });
}

export function listMyDonations(params: { limit?: number; offset?: number }) {
  return apiFetch<{ items: DonorDonationView[]; total: number }>('/donors/me/donations', {
    query: params,
  });
}
