export const E2E_IDS = {
  organization: '00000000-0000-4000-8000-000000000101',
  facilityA: '00000000-0000-4000-8000-000000000102',
  facilityB: '00000000-0000-4000-8000-000000000103',
  uiOrganization: '00000000-0000-4000-8000-000000000104',
  adminUser: '00000000-0000-4000-8000-000000000111',
  donorUser: '00000000-0000-4000-8000-000000000112',
  hospitalUser: '00000000-0000-4000-8000-000000000113',
  adminReportsUser: '00000000-0000-4000-8000-000000000114',
  adminFulfilmentUser: '00000000-0000-4000-8000-000000000115',
  donorProfile: '00000000-0000-4000-8000-000000000121',
  campaign: '00000000-0000-4000-8000-000000000131',
  scheduledDonation: '00000000-0000-4000-8000-000000000141',
  releasedDonation: '00000000-0000-4000-8000-000000000142',
  storageLocation: '00000000-0000-4000-8000-000000000151',
  unitA: '00000000-0000-4000-8000-000000000161',
  unitB: '00000000-0000-4000-8000-000000000162',
  unitC: '00000000-0000-4000-8000-000000000163',
  ruleSet: '00000000-0000-4000-8000-000000000171',
  notification: '00000000-0000-4000-8000-000000000181',
  terminalStaffDonorUser: '00000000-0000-4000-8000-000000000191',
  terminalStaffDonorProfile: '00000000-0000-4000-8000-000000000192',
  terminalRegisteredDonorUser: '00000000-0000-4000-8000-000000000193',
  terminalRegisteredDonorProfile: '00000000-0000-4000-8000-000000000194',
  terminalRequestUnitA: '00000000-0000-4000-8000-000000000195',
  terminalRequestUnitB: '00000000-0000-4000-8000-000000000196',
  terminalTransferUnit: '00000000-0000-4000-8000-000000000197',
  terminalLabUser: '00000000-0000-4000-8000-000000000198',
  terminalIsolationUnit: '00000000-0000-4000-8000-000000000199',
  terminalScopeUnit: '00000000-0000-4000-8000-000000000200',
} as const;

export const E2E_EMAILS = {
  admin: 'phase8-admin@blood-ops.invalid',
  donor: 'phase8-donor@blood-ops.invalid',
  hospital: 'phase8-hospital@blood-ops.invalid',
  adminReports: 'phase8-admin-reports@blood-ops.invalid',
  adminFulfilment: 'phase8-admin-fulfilment@blood-ops.invalid',
  terminalStaffDonor: 'phase8-terminal-staff-donor@blood-ops.invalid',
  terminalRegisteredDonor: 'phase8-terminal-registered-donor@blood-ops.invalid',
  terminalLab: 'phase8-terminal-lab@blood-ops.invalid',
} as const;

export const E2E_CODES = {
  organization: 'P8E2EORG',
  facilityA: 'P8E2EFA',
  facilityB: 'P8E2EFB',
  donor: 'P8E2EDNR',
  campaign: 'P8E2ECAMP',
  scheduledDonation: 'P8E2EDON-SCHEDULED',
  releasedDonation: 'P8E2EDON-RELEASED',
  storageLocation: 'P8E2ELOC',
  unitA: 'P8E2EUNIT-A',
  unitB: 'P8E2EUNIT-B',
  unitC: 'P8E2EUNIT-C',
  ruleSet: 'P8E2E-NONCLINICAL',
  notification: 'P8E2E-NOTIFICATION',
  terminalStaffDonor: 'P8TERM-STAFF-DONOR',
  terminalRegisteredDonor: 'P8TERM-REG-DONOR',
  terminalRequestUnitA: 'P8TERM-REQ-UNIT-A',
  terminalRequestUnitB: 'P8TERM-REQ-UNIT-B',
  terminalTransferUnit: 'P8TERM-TRF-UNIT',
  terminalIsolationUnit: 'P8TERM-ISO-UNIT',
  terminalScopeUnit: 'P8TERM-SCOPE-UNIT',
} as const;

export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} must be set for the Phase 8 browser suite`);
  return value;
}

export function e2ePassword(): string {
  return requiredEnv('E2E_PASSWORD');
}
