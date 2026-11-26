import { createHash } from 'node:crypto';
import {
  BloodGroup,
  CampaignStatus,
  FacilityStatus,
  FacilityType,
  MembershipStatus,
  OrganizationStatus,
  PrismaClient,
  UnitState,
  UserStatus,
  type Prisma,
} from '@prisma/client';
import { assertIsolatedTestDatabase } from './database-guard';
import { E2E_CODES, E2E_EMAILS, E2E_IDS, requiredEnv } from './fixtures';

/**
 * Deterministic resources used only by the terminal Phase 8 browser journeys.
 * Everything here is isolated to the local PostgreSQL test database and is
 * removed before and after every Playwright run.
 */
const TERMINAL_UNIT_IDS = [
  E2E_IDS.terminalRequestUnitA,
  E2E_IDS.terminalRequestUnitB,
  E2E_IDS.terminalTransferUnit,
  E2E_IDS.terminalIsolationUnit,
  E2E_IDS.terminalScopeUnit,
] as const;

const TERMINAL_USER_IDS = [E2E_IDS.terminalStaffDonorUser, E2E_IDS.terminalLabUser] as const;

const TERMINAL_PROFILE_IDS = [
  E2E_IDS.terminalStaffDonorProfile,
  E2E_IDS.terminalRegisteredDonorProfile,
] as const;

export const TERMINAL_REQUEST_MARKER = 'PHASE8_TERMINAL_REQUEST';

export function createTerminalDb(): PrismaClient {
  const url = requiredEnv('TEST_DATABASE_URL');
  assertIsolatedTestDatabase(url);
  return new PrismaClient({ datasources: { db: { url } } });
}

/** Mirrors the server's SHA-256 token hashing so a test can stand in for email delivery. */
export function testTokenHash(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/**
 * Grant the browser-registered donor the normal DONOR facility membership.
 * This is fixture enrolment only; registration, verification, and every
 * business operation still execute against the real API.
 */
export async function enrolRegisteredDonor(prisma: PrismaClient): Promise<string> {
  const user = await prisma.user.findUnique({
    where: { email: E2E_EMAILS.terminalRegisteredDonor },
    select: { id: true },
  });
  if (!user) throw new Error('Registered terminal donor user was not created by the browser flow');
  await assignRoleMembership(prisma, user.id, 'DONOR', E2E_IDS.facilityA);
  return user.id;
}

/** Replace a real, opaque email token with a harness-known token value. */
export async function setEmailVerificationToken(
  prisma: PrismaClient,
  userId: string,
  token: string,
): Promise<void> {
  const record = await prisma.emailVerificationToken.findFirst({
    where: { userId, usedAt: null },
    orderBy: { createdAt: 'desc' },
    select: { id: true },
  });
  if (!record)
    throw new Error('No unused email verification token exists for the registered donor');
  await prisma.emailVerificationToken.update({
    where: { id: record.id },
    data: {
      tokenHash: testTokenHash(token),
      expiresAt: new Date(Date.now() + 30 * 60_000),
    },
  });
}

/** Replace a real, opaque password-reset token with a harness-known token value. */
export async function setPasswordResetToken(
  prisma: PrismaClient,
  userId: string,
  token: string,
): Promise<void> {
  const record = await prisma.passwordResetToken.findFirst({
    where: { userId, usedAt: null },
    orderBy: { createdAt: 'desc' },
    select: { id: true },
  });
  if (!record) throw new Error('No unused password reset token exists for the terminal user');
  await prisma.passwordResetToken.update({
    where: { id: record.id },
    data: {
      tokenHash: testTokenHash(token),
      expiresAt: new Date(Date.now() + 30 * 60_000),
    },
  });
}

export async function userPasswordHash(prisma: PrismaClient, userId: string): Promise<string> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true },
  });
  if (!user) throw new Error(`Terminal user ${userId} is missing`);
  return user.passwordHash;
}

export async function restoreUserPasswordHash(
  prisma: PrismaClient,
  userId: string,
  passwordHash: string,
): Promise<void> {
  await prisma.user.update({ where: { id: userId }, data: { passwordHash } });
}

function unique(values: string[]): string[] {
  return [...new Set(values)].sort();
}

async function deleteUnits(prisma: PrismaClient, unitIds: string[]): Promise<void> {
  if (unitIds.length === 0) return;

  const [issuanceRows, transferRows, reservationRows] = await Promise.all([
    prisma.issuanceItem.findMany({
      where: { unitId: { in: unitIds } },
      select: { issuanceId: true },
    }),
    prisma.transferItem.findMany({
      where: { unitId: { in: unitIds } },
      select: { transferId: true },
    }),
    prisma.reservationItem.findMany({
      where: { unitId: { in: unitIds } },
      select: { reservationId: true },
    }),
  ]);
  const issuanceIds = unique(issuanceRows.map((row) => row.issuanceId));
  const transferIds = unique(transferRows.map((row) => row.transferId));
  const reservationIds = unique(reservationRows.map((row) => row.reservationId));
  const auditTargets = [...unitIds, ...issuanceIds, ...transferIds, ...reservationIds];

  await prisma.inventoryMovement.deleteMany({ where: { unitId: { in: unitIds } } });
  await prisma.issuanceReceipt.deleteMany({ where: { issuanceId: { in: issuanceIds } } });
  await prisma.issuanceItem.deleteMany({ where: { unitId: { in: unitIds } } });
  await prisma.issuance.deleteMany({ where: { id: { in: issuanceIds } } });
  await prisma.reservationItem.deleteMany({ where: { unitId: { in: unitIds } } });
  await prisma.reservation.deleteMany({ where: { id: { in: reservationIds } } });
  await prisma.transferItem.deleteMany({ where: { unitId: { in: unitIds } } });
  await prisma.transfer.deleteMany({ where: { id: { in: transferIds } } });
  await prisma.notification.deleteMany({
    where: { resourceId: { in: [...issuanceIds, ...transferIds] } },
  });
  await prisma.auditEvent.deleteMany({ where: { targetId: { in: auditTargets } } });
  await prisma.bloodComponentUnit.deleteMany({ where: { id: { in: unitIds } } });
}

async function deleteDonationTree(prisma: PrismaClient, donationId: string): Promise<void> {
  const units = await prisma.bloodComponentUnit.findMany({
    where: { donationId },
    select: { id: true },
  });
  await deleteUnits(
    prisma,
    units.map((unit) => unit.id),
  );
  await prisma.donationScreening.deleteMany({ where: { donationId } });
  await prisma.notification.deleteMany({
    where: { resourceType: 'Donation', resourceId: donationId },
  });
  await prisma.auditEvent.deleteMany({ where: { targetId: donationId } });
  await prisma.donation.deleteMany({ where: { id: donationId } });
}

async function deleteProfileTree(prisma: PrismaClient, profileId: string): Promise<void> {
  const [registrations, donations] = await Promise.all([
    prisma.campaignRegistration.findMany({
      where: { donorProfileId: profileId },
      select: { id: true },
    }),
    prisma.donation.findMany({ where: { donorProfileId: profileId }, select: { id: true } }),
  ]);
  for (const donation of donations) await deleteDonationTree(prisma, donation.id);

  const targetIds = [
    profileId,
    ...registrations.map((registration) => registration.id),
    ...donations.map((donation) => donation.id),
  ];
  await prisma.campaignRegistration.deleteMany({ where: { donorProfileId: profileId } });
  await prisma.donorDeferral.deleteMany({ where: { donorProfileId: profileId } });
  await prisma.notification.deleteMany({ where: { resourceId: { in: targetIds } } });
  await prisma.auditEvent.deleteMany({ where: { targetId: { in: targetIds } } });
  await prisma.donorProfile.deleteMany({ where: { id: profileId } });
}

async function deleteMarkedRequests(prisma: PrismaClient): Promise<void> {
  const requests = await prisma.bloodRequest.findMany({
    where: { operationalNotes: { contains: TERMINAL_REQUEST_MARKER } },
    select: { id: true },
  });
  const requestIds = requests.map((request) => request.id);
  if (requestIds.length === 0) return;

  const issuances = await prisma.issuance.findMany({
    where: { requestId: { in: requestIds } },
    select: { id: true },
  });
  const issuanceIds = issuances.map((issuance) => issuance.id);
  const targetIds = [...requestIds, ...issuanceIds];

  await prisma.issuanceReceipt.deleteMany({ where: { issuanceId: { in: issuanceIds } } });
  await prisma.issuanceItem.deleteMany({ where: { issuanceId: { in: issuanceIds } } });
  await prisma.issuance.deleteMany({ where: { id: { in: issuanceIds } } });
  await prisma.reservationItem.deleteMany({
    where: { reservation: { requestId: { in: requestIds } } },
  });
  await prisma.reservation.deleteMany({ where: { requestId: { in: requestIds } } });
  await prisma.notification.deleteMany({ where: { resourceId: { in: targetIds } } });
  await prisma.auditEvent.deleteMany({ where: { targetId: { in: targetIds } } });
  await prisma.bloodRequest.deleteMany({ where: { id: { in: requestIds } } });
}

/** Remove every deterministic terminal-journey resource from the isolated DB. */
export async function cleanupTerminalFixtures(prisma: PrismaClient): Promise<void> {
  await deleteUnits(prisma, [...TERMINAL_UNIT_IDS]);
  await deleteMarkedRequests(prisma);
  for (const profileId of TERMINAL_PROFILE_IDS) await deleteProfileTree(prisma, profileId);

  // The registered donor is created by the browser journey itself, so its id is
  // not deterministic. Clean it up by the isolated fixture email address.
  const registeredUser = await prisma.user.findUnique({
    where: { email: E2E_EMAILS.terminalRegisteredDonor },
    select: { id: true },
  });
  if (registeredUser) {
    const dynamicProfiles = await prisma.donorProfile.findMany({
      where: { userId: registeredUser.id },
      select: { id: true },
    });
    for (const profile of dynamicProfiles) await deleteProfileTree(prisma, profile.id);
  }
  const userIds = [...TERMINAL_USER_IDS, ...(registeredUser ? [registeredUser.id] : [])];
  await prisma.emailVerificationToken.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.passwordResetToken.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.session.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.notification.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.auditEvent.deleteMany({ where: { actorUserId: { in: userIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
}

async function assignRoleMembership(
  prisma: PrismaClient,
  userId: string,
  roleCode: string,
  facilityId: string,
): Promise<void> {
  const role = await prisma.role.findUnique({ where: { code: roleCode } });
  if (!role) throw new Error(`Seeded ${roleCode} role is missing`);
  await prisma.facilityMembership.upsert({
    where: {
      userId_facilityId_roleId: { userId, facilityId, roleId: role.id },
    },
    update: { status: MembershipStatus.ACTIVE },
    create: {
      userId,
      facilityId,
      roleId: role.id,
      status: MembershipStatus.ACTIVE,
    },
  });
}

/** Create the isolated units/profiles used by the terminal journeys. */
export async function seedTerminalFixtures(
  prisma: PrismaClient,
  passwordHash: string,
): Promise<void> {
  const organization = await prisma.organization.upsert({
    where: { id: E2E_IDS.organization },
    update: {
      name: 'Phase 8 E2E Organization',
      code: E2E_CODES.organization,
      status: OrganizationStatus.ACTIVE,
    },
    create: {
      id: E2E_IDS.organization,
      name: 'Phase 8 E2E Organization',
      code: E2E_CODES.organization,
      status: OrganizationStatus.ACTIVE,
    },
  });

  const facility = await prisma.facility.upsert({
    where: { id: E2E_IDS.facilityA },
    update: {
      organizationId: organization.id,
      code: E2E_CODES.facilityA,
      name: 'Phase 8 Blood Bank',
      type: FacilityType.BLOOD_BANK,
      status: FacilityStatus.ACTIVE,
    },
    create: {
      id: E2E_IDS.facilityA,
      organizationId: organization.id,
      code: E2E_CODES.facilityA,
      name: 'Phase 8 Blood Bank',
      type: FacilityType.BLOOD_BANK,
      status: FacilityStatus.ACTIVE,
    },
  });

  await prisma.bloodDrive.upsert({
    where: { id: E2E_IDS.campaign },
    update: {
      facilityId: facility.id,
      name: 'Phase 8 E2E Donation Drive',
      status: CampaignStatus.PUBLISHED,
      startsAt: new Date(Date.now() - 60 * 60 * 1000),
      endsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
    create: {
      id: E2E_IDS.campaign,
      facilityId: facility.id,
      createdById: E2E_IDS.adminUser,
      name: 'Phase 8 E2E Donation Drive',
      description: 'Browser-test fixture campaign. Not a real donation event.',
      location: 'Isolated test facility',
      startsAt: new Date(Date.now() - 60 * 60 * 1000),
      endsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      capacity: 20,
      targetUnits: 10,
      status: CampaignStatus.PUBLISHED,
    },
  });

  for (const user of [
    {
      id: E2E_IDS.terminalStaffDonorUser,
      email: E2E_EMAILS.terminalStaffDonor,
      roleCode: 'DONOR',
      facilityId: E2E_IDS.facilityA,
    },
    {
      id: E2E_IDS.terminalLabUser,
      email: E2E_EMAILS.terminalLab,
      roleCode: 'LAB_STAFF',
      facilityId: E2E_IDS.facilityA,
    },
  ]) {
    await prisma.user.upsert({
      where: { id: user.id },
      update: {
        email: user.email,
        passwordHash,
        status: UserStatus.ACTIVE,
        emailVerifiedAt: new Date(),
        failedLoginCount: 0,
        lockedUntilAt: null,
      },
      create: {
        id: user.id,
        email: user.email,
        passwordHash,
        status: UserStatus.ACTIVE,
        emailVerifiedAt: new Date(),
      },
    });
    await assignRoleMembership(prisma, user.id, user.roleCode, user.facilityId);
  }

  await prisma.donorProfile.upsert({
    where: { id: E2E_IDS.terminalStaffDonorProfile },
    update: {
      userId: E2E_IDS.terminalStaffDonorUser,
      publicCode: E2E_CODES.terminalStaffDonor,
      name: 'Phase 8 Terminal Staff Donor',
    },
    create: {
      id: E2E_IDS.terminalStaffDonorProfile,
      userId: E2E_IDS.terminalStaffDonorUser,
      publicCode: E2E_CODES.terminalStaffDonor,
      name: 'Phase 8 Terminal Staff Donor',
    },
  });

  const componentType = await prisma.componentType.findUnique({ where: { code: 'RBC' } });
  if (!componentType) throw new Error('Seeded RBC component type is missing');

  const unitSpecs = [
    {
      id: E2E_IDS.terminalRequestUnitA,
      code: E2E_CODES.terminalRequestUnitA,
      facilityId: E2E_IDS.facilityA,
    },
    {
      id: E2E_IDS.terminalRequestUnitB,
      code: E2E_CODES.terminalRequestUnitB,
      facilityId: E2E_IDS.facilityA,
    },
    {
      id: E2E_IDS.terminalTransferUnit,
      code: E2E_CODES.terminalTransferUnit,
      facilityId: E2E_IDS.facilityA,
    },
    {
      id: E2E_IDS.terminalIsolationUnit,
      code: E2E_CODES.terminalIsolationUnit,
      facilityId: E2E_IDS.facilityB,
    },
    {
      id: E2E_IDS.terminalScopeUnit,
      code: E2E_CODES.terminalScopeUnit,
      facilityId: E2E_IDS.facilityB,
    },
  ];
  for (const spec of unitSpecs) {
    const data: Prisma.BloodComponentUnitUncheckedCreateInput = {
      id: spec.id,
      publicCode: spec.code,
      donationId: E2E_IDS.releasedDonation,
      componentTypeId: componentType.id,
      facilityId: spec.facilityId,
      bloodGroup: BloodGroup.A_POS,
      state: UnitState.AVAILABLE,
      volumeMl: 300,
      collectionAt: new Date(),
      processedAt: new Date(),
      releasedAt: new Date(),
      expiresAt: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000),
    };
    await prisma.bloodComponentUnit.upsert({
      where: { id: spec.id },
      update: {
        publicCode: spec.code,
        donationId: E2E_IDS.releasedDonation,
        componentTypeId: componentType.id,
        facilityId: spec.facilityId,
        storageLocationId: null,
        bloodGroup: BloodGroup.A_POS,
        state: UnitState.AVAILABLE,
        volumeMl: 300,
        expiresAt: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000),
        receivedAt: null,
        issuedAt: null,
      },
      create: data,
    });
  }
}
