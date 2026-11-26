import { apiFetch } from './client';
import type { DonationState, DonationView, PageResult } from './types';

export function listDonations(params: { state?: DonationState; limit?: number; offset?: number }) {
  return apiFetch<PageResult<DonationView>>('/donations', { query: params });
}

export function getDonation(donationId: string) {
  return apiFetch<DonationView>(`/donations/${donationId}`);
}

export interface CreateDonationInput {
  facilityId: string;
  donorProfileId?: string;
  donorReference?: string;
  scheduledFor?: string;
  volumeMl?: number;
  bloodGroup?: string;
}

export function createDonation(input: CreateDonationInput) {
  return apiFetch<DonationView>('/donations', { method: 'POST', body: input });
}

export function checkInDonation(donationId: string) {
  return apiFetch<DonationView>(`/donations/${donationId}/check-in`, { method: 'POST' });
}

export function collectDonation(
  donationId: string,
  input: { volumeMl?: number; bloodGroup?: string },
) {
  return apiFetch<DonationView>(`/donations/${donationId}/collect`, {
    method: 'POST',
    body: input,
  });
}

export function screenDonation(
  donationId: string,
  input: { bloodGroup?: string; notes?: string; decision?: 'PASS' },
) {
  return apiFetch<DonationView>(`/donations/${donationId}/screen`, {
    method: 'POST',
    body: input,
  });
}

export function rejectDonation(
  donationId: string,
  input: { reasonCode: string; reasonNote?: string },
) {
  return apiFetch<DonationView>(`/donations/${donationId}/reject`, {
    method: 'POST',
    body: input,
  });
}

export function releaseDonation(donationId: string) {
  return apiFetch<DonationView>(`/donations/${donationId}/release`, { method: 'POST' });
}
