export interface Envelope<T> {
  data: T;
  meta: { requestId: string };
}

export interface PageResult<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

/**
 * Mirrors the Prisma `BloodGroup` enum exactly. The API validates enum values,
 * so the frontend must send `A_POS`, not a display form such as `A_POSITIVE`.
 */
export type BloodGroup =
  'A_POS' | 'A_NEG' | 'B_POS' | 'B_NEG' | 'AB_POS' | 'AB_NEG' | 'O_POS' | 'O_NEG' | 'UNKNOWN';

export type RequestUrgency = 'NORMAL' | 'URGENT' | 'EMERGENCY' | 'CRITICAL';

export type RequestStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'RESERVED'
  | 'PARTIALLY_FULFILLED'
  | 'FULFILLED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'EXPIRED';

export type DonationState =
  | 'SCHEDULED'
  | 'CHECKED_IN'
  | 'COLLECTED'
  | 'SCREENING'
  | 'QUARANTINED'
  | 'RELEASED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'COMPLETED';

export type UnitState =
  | 'COLLECTED'
  | 'QUARANTINED'
  | 'AVAILABLE'
  | 'RESERVED'
  | 'TRANSFER_PENDING'
  | 'IN_TRANSIT'
  | 'RECEIVED'
  | 'RECEIVED_BY_DESTINATION'
  | 'ISSUED'
  | 'EXPIRED'
  | 'DISCARDED'
  | 'RECALLED'
  | 'CLOSED'
  | 'USED';

export type TransferStatus =
  | 'REQUESTED'
  | 'APPROVED'
  | 'PACKED'
  | 'DISPATCHED'
  | 'IN_TRANSIT'
  | 'RECEIVED'
  | 'REJECTED'
  | 'CANCELLED';

export type ReservationStatus =
  'ACTIVE' | 'CONFIRMED' | 'CONVERTED_TO_ISSUANCE' | 'RELEASED' | 'CANCELLED' | 'EXPIRED';

export type IssuanceStatus = 'CREATED' | 'CONFIRMED' | 'RECEIVED_BY_DESTINATION' | 'CANCELLED';

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  status: string;
  createdAt: string;
}

export interface MeView {
  user: SessionUser;
  globalRoles: string[];
  memberships: Array<{
    id: string;
    facilityId: string;
    facilityCode: string;
    facilityName: string;
    organizationId: string;
    organizationName: string;
    organizationCode: string;
    status: string;
    role: string;
  }>;
  effectivePermissions: string[];
}

export interface OrganizationView {
  id: string;
  code: string;
  name: string;
  status: string;
  contactEmail: string | null;
  contactPhone: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  region: string | null;
  postalCode: string | null;
  country: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FacilityView {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  type: string;
  status: string;
  contactEmail: string | null;
  contactPhone: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  region: string | null;
  postalCode: string | null;
  country: string | null;
  createdAt: string;
  updatedAt: string;
  organization: { id: string; name: string; code: string; status: string };
}

export interface FacilityMembershipView {
  id: string;
  userId: string;
  email: string;
  name: string | null;
  status: string;
  roleCode: string;
  roleName: string;
  assignedAt: string;
}

export interface UserListItem {
  id: string;
  email: string;
  name: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
  globalRoles: string[];
}

export interface DonorProfileView {
  id: string;
  publicCode: string;
  name: string;
  dateOfBirth: string | null;
  bloodGroup: BloodGroup | null;
  createdAt: string;
  updatedAt: string;
}

export interface DonorDonationView {
  id: string;
  publicCode: string;
  state: DonationState;
  scheduledFor: string;
  checkedInAt: string | null;
  collectedAt: string | null;
  volumeMl: number | null;
  bloodGroup: BloodGroup | null;
  createdAt: string;
  facility: { id: string; name: string; code: string } | null;
  campaignName: string | null;
}

export interface DeferralView {
  id: string;
  reasonCode: string;
  reasonNote: string | null;
  effectiveAt: string;
  expiresAt: string | null;
  resolvedAt: string | null;
  active: boolean;
}

export interface ComponentTypeView {
  id: string;
  code: string;
  name: string;
  category: string;
  description: string | null;
  shelfLifeDays: number | null;
  isActive: boolean;
}

export interface StorageLocationView {
  id: string;
  facilityId: string;
  code: string;
  name: string;
  description: string | null;
  isActive: boolean;
}

export interface FacilityRef {
  id: string;
  name: string;
  code: string;
}

export interface DonationView {
  id: string;
  publicCode: string;
  donor: { id: string; publicCode: string; name: string } | null;
  facility: FacilityRef;
  campaign: { id: string; name: string } | null;
  state: DonationState;
  scheduledFor: string;
  checkedInAt: string | null;
  collectedAt: string | null;
  volumeMl: number | null;
  bloodGroup: BloodGroup | null;
  screening: {
    result: string;
    bloodGroup: BloodGroup;
    notes: string | null;
    completedAt: string | null;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryMovement {
  id: string;
  unitId: string;
  facilityId: string | null;
  actorUserId: string | null;
  movementType: string;
  fromState: UnitState | null;
  toState: UnitState | null;
  reservationId: string | null;
  transferId: string | null;
  issuanceId: string | null;
  reason: string | null;
  occurredAt: string;
}

export interface InventoryUnit {
  id: string;
  publicCode: string;
  donationId: string;
  componentTypeId: string;
  facilityId: string;
  storageLocationId: string | null;
  bloodGroup: BloodGroup;
  state: UnitState;
  volumeMl: number | null;
  collectionAt: string;
  processedAt: string | null;
  expiresAt: string;
  releasedAt: string | null;
  discardedAt: string | null;
  recalledAt: string | null;
  receivedAt: string | null;
  issuedAt: string | null;
  createdAt: string;
  updatedAt: string;
  componentType: ComponentTypeView;
  storageLocation: StorageLocationView | null;
  facility: FacilityRef;
  movements?: InventoryMovement[];
}

export interface RequestLineView {
  id: string;
  componentType: { id: string; code: string; name: string; category: string };
  bloodGroupRequired: BloodGroup | null;
  quantityRequested: number;
  quantityReserved: number;
  quantityIssued: number;
  notes: string | null;
}

export interface RequestView {
  id: string;
  publicCode: string;
  facility: { id: string; name: string; code: string; organizationId: string };
  requestedBy: { id: string; email: string; name: string | null } | null;
  urgency: RequestUrgency;
  status: RequestStatus;
  requiredByAt: string | null;
  patientReferenceCode: string | null;
  operationalNotes: string | null;
  rejectionReason: string | null;
  cancellationReason: string | null;
  emergencyEscalatedAt: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  approvedAt: string | null;
  rejectedAt: string | null;
  cancelledAt: string | null;
  fulfilledAt: string | null;
  expiredAt: string | null;
  ruleSetVersion: string | null;
  lines: RequestLineView[];
  createdAt: string;
  updatedAt: string;
}

export interface MatchCandidate {
  unitId: string;
  publicCode: string;
  componentTypeId: string;
  bloodGroup: string;
  expiresAt: string;
  state: string;
  effectiveState: string;
  eligible: boolean;
  exclusionReasons: string[];
  fefoRank: number | null;
}

export interface MatchLine {
  requestLineId: string;
  componentTypeId: string;
  componentTypeCategory: string;
  bloodGroupRequired: string | null;
  quantityRequested: number;
  quantityReserved: number;
  quantityIssued: number;
  quantityNeeded: number;
  quantityEligible: number;
  shortfall: number;
  candidates: MatchCandidate[];
}

export interface MatchingResult {
  requestId: string;
  facilityId: string;
  matchedAt: string;
  ruleSet: {
    id: string;
    code: string;
    version: string;
    isNonClinicalFixture: boolean;
  };
  advisoryNotice: string;
  lines: MatchLine[];
}

export interface ReservationItemView {
  id: string;
  reservationId: string;
  unitId: string;
  requestLineId: string | null;
  isActive: boolean;
  unit: {
    id: string;
    publicCode: string;
    state: UnitState;
    expiresAt: string;
    bloodGroup: BloodGroup;
    componentTypeId: string;
  };
  requestLine: {
    id: string;
    componentTypeId: string;
    bloodGroupRequired: BloodGroup | null;
  } | null;
}

export interface ReservationView {
  id: string;
  requestId: string | null;
  facilityId: string;
  status: ReservationStatus;
  expiresAt: string | null;
  confirmedAt: string | null;
  convertedAt: string | null;
  releasedAt: string | null;
  cancelledAt: string | null;
  ruleSetVersion: string | null;
  createdAt: string;
  updatedAt: string;
  items: ReservationItemView[];
  request: { id: string; publicCode: string; status: RequestStatus; facilityId: string } | null;
  facility: FacilityRef;
}

export interface IssuanceItemView {
  id: string;
  issuanceId: string;
  unitId: string;
  unit: {
    id: string;
    publicCode: string;
    state: UnitState;
    bloodGroup: BloodGroup;
    componentTypeId: string;
    expiresAt: string;
    facilityId: string;
  };
  reservationItem: { id: string; isActive: boolean; requestLineId: string | null } | null;
  issuedAt: string | null;
  receivedAt: string | null;
}

export interface IssuanceView {
  id: string;
  publicCode: string;
  requestId: string | null;
  reservationId: string | null;
  facilityId: string;
  issuedByUserId: string | null;
  status: IssuanceStatus;
  issuedAt: string | null;
  confirmedAt: string | null;
  cancelledAt: string | null;
  destinationFacilityId: string | null;
  destinationReference: string | null;
  handoffAt: string | null;
  receivedAt: string | null;
  receivedByUserId: string | null;
  receiptReference: string | null;
  notes: string | null;
  ruleSetVersion: string | null;
  createdAt: string;
  updatedAt: string;
  request: {
    id: string;
    publicCode: string;
    status: RequestStatus;
    urgency: RequestUrgency;
    facilityId: string;
    requestedByUserId: string | null;
  } | null;
  reservation: { id: string; status: ReservationStatus; ruleSetVersion: string | null } | null;
  facility: FacilityRef;
  destinationFacility: FacilityRef | null;
  items: IssuanceItemView[];
}

export interface TransferItemView {
  id: string;
  transferId: string;
  unitId: string;
  isActive: boolean;
  dispatchedAt: string | null;
  receivedAt: string | null;
  unit: {
    id: string;
    publicCode: string;
    state: UnitState;
    bloodGroup: BloodGroup;
    componentTypeId: string;
    expiresAt: string;
    facilityId: string;
  };
}

export interface TransferView {
  id: string;
  publicCode: string;
  sourceFacilityId: string;
  destinationFacilityId: string;
  requestedByUserId: string | null;
  status: TransferStatus;
  notes: string | null;
  cancellationReason: string | null;
  rejectionReason: string | null;
  requestedAt: string;
  approvedAt: string | null;
  packedAt: string | null;
  dispatchedAt: string | null;
  inTransitAt: string | null;
  receivedAt: string | null;
  cancelledAt: string | null;
  rejectedAt: string | null;
  createdAt: string;
  updatedAt: string;
  sourceFacility: { id: string; name: string; code: string; organizationId: string };
  destinationFacility: { id: string; name: string; code: string; organizationId: string };
  requestedBy: { id: string; email: string; name: string | null } | null;
  approvedBy: { id: string; email: string; name: string | null } | null;
  dispatchedBy: { id: string; email: string; name: string | null } | null;
  receivedBy: { id: string; email: string; name: string | null } | null;
  items: TransferItemView[];
}

export interface NotificationView {
  id: string;
  type: string;
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL';
  title: string;
  body: string;
  facilityId: string | null;
  resourceType: string | null;
  resourceId: string | null;
  metadata: unknown;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationPage extends PageResult<NotificationView> {
  unreadCount: number;
}

export interface NotificationPreference {
  type: string;
  channel: 'IN_APP' | 'EMAIL' | 'SMS';
  enabled: boolean;
}

export interface CampaignView {
  id: string;
  facilityId: string;
  facility: FacilityRef;
  name: string;
  description: string | null;
  location: string | null;
  startsAt: string;
  endsAt: string;
  targetUnits: number | null;
  capacity: number | null;
  status: 'DRAFT' | 'PUBLISHED' | 'CANCELLED' | 'COMPLETED';
  registrationCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface RegistrationView {
  id: string;
  campaignId: string;
  donor: { id: string; publicCode: string; name: string };
  status: 'CONFIRMED' | 'CHECKED_IN' | 'CANCELLED';
  checkedInAt: string | null;
  createdAt: string;
}

export interface InventoryStateCounts {
  available: number;
  quarantined: number;
  reserved: number;
  inTransit: number;
  issued: number;
  expired: number;
  discarded: number;
  recalled: number;
  other: number;
  total: number;
}

export interface InventoryComponentRow {
  componentTypeId: string;
  code: string;
  name: string;
  category: string;
  available: number;
  quarantined: number;
  reserved: number;
  inTransit: number;
  issued: number;
  expired: number;
  discarded: number;
  recalled: number;
  other: number;
  total: number;
}

export interface ExpirationMetrics {
  eligibleUnits: number;
  expiringUnits: number;
  terminalExpired: number;
  terminalDiscarded: number;
  terminalRecalled: number;
  windowDays: number;
  cutoff: string;
}

export interface InventoryAnalytics {
  generatedAt: string;
  scope: ReportScope;
  snapshotAt: string;
  states: InventoryStateCounts;
  activeReservationClaims: number;
  components: InventoryComponentRow[];
  expiration: ExpirationMetrics;
}

export interface ReportScope {
  level: string;
  facilityIds: string[] | null;
}

export interface AnalyticsRange {
  start: string;
  end: string;
}

export interface DonationTrendPoint {
  weekStart: string;
  donations: number;
  volumeMl: number;
}

export interface DonationAnalytics {
  range: AnalyticsRange;
  scope: ReportScope;
  totalDonations: number;
  totalVolumeMl: number;
  donationsWithVolume: number;
  averageVolumeMl: number;
  releasedCount: number;
  rejectedCount: number;
  completedCount: number;
  collectionRate: number;
  byState: Record<string, number>;
  byBloodGroup: Record<string, number>;
  trends: DonationTrendPoint[];
}

export interface RequestAnalytics {
  range: AnalyticsRange;
  scope: ReportScope;
  totalRequests: number;
  byStatus: Record<string, number>;
  byUrgency: Record<string, number>;
  emergencyEscalations: number;
  fulfilled: number;
  partiallyFulfilled: number;
  pending: number;
  cancelled: number;
  averageTimeToApprovalHours: number | null;
}

export interface IssuanceMetrics {
  totalIssuances: number;
  byStatus: Record<string, number>;
  confirmedUnits: number;
  cancelledUnits: number;
  duplicateUnitReferences: number;
  confirmationRate: number;
}

export interface TransferMetrics {
  totalTransfers: number;
  byStatus: Record<string, number>;
  completedTransfers: number;
  inTransitTransfers: number;
  rejectedTransfers: number;
  cancelledTransfers: number;
}

export interface FulfillmentAnalytics {
  range: AnalyticsRange;
  scope: ReportScope;
  issuances: IssuanceMetrics;
  transfers: TransferMetrics;
}

export interface AnalyticsSummary {
  generatedAt: string;
  range: AnalyticsRange;
  scope: ReportScope;
  inventory: {
    snapshotAt: string;
    states: InventoryStateCounts;
    activeReservationClaims: number;
    components: InventoryComponentRow[];
    expiration: ExpirationMetrics;
  };
  donations: Omit<DonationAnalytics, 'range' | 'scope'>;
  requests: Omit<RequestAnalytics, 'range' | 'scope'>;
  fulfillment: { issuances: IssuanceMetrics; transfers: TransferMetrics };
}

export interface ExpiringUnitRow {
  id: string;
  publicCode: string;
  bloodGroup: BloodGroup;
  state: UnitState;
  collectionAt: string;
  expiresAt: string;
  componentType: { code: string; name: string; category: string };
  facility: FacilityRef;
}

export interface ExpiringResult {
  generatedAt: string;
  scope: ReportScope;
  window: { days: number; cutoff: string };
  pagination: { total: number; limit: number; offset: number; hasMore: boolean };
  items: ExpiringUnitRow[];
}

export type ReportKind = 'donations' | 'inventory' | 'requests' | 'issuances' | 'transfers';
