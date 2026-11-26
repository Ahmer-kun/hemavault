import { apiFetch } from './client';
import type {
  FacilityMembershipView,
  FacilityView,
  OrganizationView,
  PageResult,
  UserListItem,
} from './types';

export function listOrganizations(params: { limit?: number; offset?: number }) {
  return apiFetch<PageResult<OrganizationView>>('/organizations', { query: params });
}

export interface CreateOrganizationInput {
  name: string;
  code: string;
  contactEmail?: string;
  contactPhone?: string;
  city?: string;
  region?: string;
  country?: string;
}

export function createOrganization(input: CreateOrganizationInput) {
  return apiFetch<OrganizationView>('/organizations', { method: 'POST', body: input });
}

export interface UpdateOrganizationInput {
  name?: string;
  status?: string;
  contactEmail?: string | null;
  contactPhone?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  region?: string | null;
  postalCode?: string | null;
  country?: string | null;
}

export function updateOrganization(organizationId: string, input: UpdateOrganizationInput) {
  return apiFetch<OrganizationView>(`/organizations/${organizationId}`, {
    method: 'PATCH',
    body: input,
  });
}

export function listFacilities(params: { limit?: number; offset?: number }) {
  return apiFetch<PageResult<FacilityView>>('/facilities', { query: params });
}

export function getFacility(facilityId: string) {
  return apiFetch<FacilityView>(`/facilities/${facilityId}`);
}

export interface FacilityInput {
  name: string;
  type: string;
  status?: string;
  contactEmail?: string;
  contactPhone?: string;
  city?: string;
  region?: string;
  country?: string;
}

export function createFacility(input: FacilityInput & { organizationId: string; code: string }) {
  return apiFetch<FacilityView>('/facilities', { method: 'POST', body: input });
}

export interface UpdateFacilityInput {
  name?: string;
  type?: string;
  status?: string;
  contactEmail?: string | null;
  contactPhone?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  region?: string | null;
  postalCode?: string | null;
  country?: string | null;
}

export function updateFacility(facilityId: string, input: UpdateFacilityInput) {
  return apiFetch<FacilityView>(`/facilities/${facilityId}`, { method: 'PATCH', body: input });
}

export function listFacilityMembers(
  facilityId: string,
  params: { limit?: number; offset?: number },
) {
  return apiFetch<PageResult<FacilityMembershipView>>(`/facilities/${facilityId}/members`, {
    query: params,
  });
}

export function addFacilityMember(facilityId: string, input: { userId: string; role: string }) {
  return apiFetch<{ membership: FacilityMembershipView }>(`/facilities/${facilityId}/members`, {
    method: 'POST',
    body: input,
  });
}

export function removeFacilityMember(facilityId: string, memberId: string) {
  return apiFetch<{ removed: boolean }>(`/facilities/${facilityId}/members/${memberId}`, {
    method: 'DELETE',
  });
}

export function listUsers(params: { search?: string; limit?: number; offset?: number }) {
  return apiFetch<PageResult<UserListItem>>('/users', { query: params });
}

export function assignGlobalRole(userId: string, role: string) {
  return apiFetch<{ role: string }>(`/users/${userId}/roles`, {
    method: 'POST',
    body: { role },
  });
}

export function removeGlobalRole(userId: string, roleCode: string) {
  return apiFetch<{ removed: boolean }>(`/users/${userId}/roles/${encodeURIComponent(roleCode)}`, {
    method: 'DELETE',
  });
}
