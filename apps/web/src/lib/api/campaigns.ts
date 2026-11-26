import { apiFetch } from './client';
import type { CampaignView, DonationView, PageResult, RegistrationView } from './types';

export function listCampaigns(params: { limit?: number; offset?: number }) {
  return apiFetch<PageResult<CampaignView>>('/campaigns', { query: params });
}

export function getCampaign(campaignId: string) {
  return apiFetch<CampaignView>(`/campaigns/${campaignId}`);
}

export interface CampaignInput {
  facilityId: string;
  name: string;
  description?: string;
  location?: string;
  startsAt: string;
  endsAt: string;
  targetUnits?: number;
  capacity?: number;
}

export function createCampaign(input: CampaignInput) {
  return apiFetch<CampaignView>('/campaigns', { method: 'POST', body: input });
}

export function updateCampaign(
  campaignId: string,
  input: Partial<CampaignInput> & { status?: string },
) {
  return apiFetch<CampaignView>(`/campaigns/${campaignId}`, { method: 'PATCH', body: input });
}

export function publishCampaign(campaignId: string) {
  return apiFetch<CampaignView>(`/campaigns/${campaignId}/publish`, { method: 'POST' });
}

export function cancelCampaign(campaignId: string) {
  return apiFetch<CampaignView>(`/campaigns/${campaignId}/cancel`, { method: 'POST' });
}

export function registerForCampaign(campaignId: string) {
  return apiFetch<RegistrationView>(`/campaigns/${campaignId}/registrations`, {
    method: 'POST',
    body: {},
  });
}

export function cancelCampaignRegistration(campaignId: string, registrationId: string) {
  return apiFetch<RegistrationView>(`/campaigns/${campaignId}/registrations/${registrationId}`, {
    method: 'DELETE',
  });
}

export function getMyCampaignRegistration(campaignId: string) {
  return apiFetch<RegistrationView | null>(`/campaigns/${campaignId}/registrations/me`);
}

export function listCampaignRegistrations(campaignId: string) {
  return apiFetch<RegistrationView[]>(`/campaigns/${campaignId}/registrations`);
}

export interface CampaignCheckInResult {
  donor: { id: string; publicCode: string; name: string };
  registrationStatus: RegistrationView['status'];
  registrationCheckedInAt: string | null;
  donation: DonationView;
}

export function checkInCampaignRegistration(campaignId: string, donorReference: string) {
  return apiFetch<CampaignCheckInResult>(`/campaigns/${campaignId}/check-ins`, {
    method: 'POST',
    body: { donorReference },
  });
}
