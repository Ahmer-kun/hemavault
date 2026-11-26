import { hash } from '@node-rs/argon2';
import {
  BloodGroup,
  CampaignStatus,
  DonationState,
  FacilityStatus,
  FacilityType,
  MembershipStatus,
  NotificationPriority,
  NotificationType,
  OrganizationStatus,
  PrismaClient,
  UnitState,
  UserStatus,
  type Prisma,
} from '@prisma/client';
import { assertIsolatedTestDatabase } from './database-guard';
import { E2E_CODES, E2E_EMAILS, E2E_IDS, e2ePassword, requiredEnv } from './fixtures';
import { cleanupTerminalFixtures, seedTerminalFixtures } from './terminal-fixtures';

async function deleteUnits(prisma: PrismaClient, unitIds: string[]): Promise<void> {
  if (unitIds.length === 0) return;
  await prisma.inventoryMovement.deleteMany({ where: { unitId: { in: unitIds } } });
  await prisma.transferItem.deleteMany({ where: { unitId: { in: unitIds } } });
  await prisma.issuanceItem.deleteMany({ where: { unitId: { in: unitIds } } });
  await prisma.reservationItem.deleteMany({ where: { unitId: { in: unitIds } } });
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
  await prisma.donation.deleteMany({ where: { id: donationId } });
}

async function assignGlobalRole(prisma: PrismaClient, userId: string, code: string): Promise<void> {
  const role = await prisma.role.findUnique({ where: { code } });
  if (!role) throw new Error(`Seeded role ${code} is missing`);
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId, roleId: role.id } },
    update: {},
    create: { userId, roleId: role.id },
  });
}

async function assignMembership(
  prisma: PrismaClient,
  userId: string,
  facilityId: string,
  code: string,
): Promise<void> {
  const role = await prisma.role.findUnique({ where: { code } });
  if (!role) throw new Error(`Seeded role ${code} is missing`);
  await prisma.facilityMembership.upsert({
    where: { userId_facilityId_roleId: { userId, facilityId, roleId: role.id } },
    update: { status: MembershipStatus.ACTIVE },
    create: { userId, facilityId, roleId: role.id, status: MembershipStatus.ACTIVE },
  });
}

export default async function globalSetup(): Promise<void> {
  const url = requiredEnv('TEST_DATABASE_URL');
  assertIsolatedTestDatabase(url);
  const passwordHash = await hash(e2ePassword(), {
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
  const prisma = new PrismaClient({ datasources: { db: { url } } });

  try {
    // Remove only deterministic fixtures owned by this suite in the isolated DB.
    await cleanupTerminalFixtures(prisma);
    await prisma.organization.deleteMany({ where: { id: E2E_IDS.uiOrganization } });

    const registrations = await prisma.campaignRegistration.findMany({
      where: { campaignId: E2E_IDS.campaign },
      select: { id: true },
    });
    for (const registration of registrations) {
      const donations = await prisma.donation.findMany({
        where: { campaignRegistrationId: registration.id },
        select: { id: true },
      });
      for (const donation of donations) await deleteDonationTree(prisma, donation.id);
    }
    await prisma.campaignRegistration.deleteMany({ where: { campaignId: E2E_IDS.campaign } });

    await deleteDonationTree(prisma, E2E_IDS.scheduledDonation);
    await deleteDonationTree(prisma, E2E_IDS.releasedDonation);
    await deleteUnits(prisma, [E2E_IDS.unitA, E2E_IDS.unitB, E2E_IDS.unitC]);

    await prisma.organization.upsert({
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

    const facilitySeeds: Array<{
      id: string;
      code: string;
      name: string;
      type: FacilityType;
    }> = [
      {
        id: E2E_IDS.facilityA,
        code: E2E_CODES.facilityA,
        name: 'Phase 8 Blood Bank',
        type: FacilityType.BLOOD_BANK,
      },
      {
        id: E2E_IDS.facilityB,
        code: E2E_CODES.facilityB,
        name: 'Phase 8 Hospital',
        type: FacilityType.HOSPITAL,
      },
    ];
    for (const facility of facilitySeeds) {
      await prisma.facility.upsert({
        where: { id: facility.id },
        update: {
          organization: { connect: { id: E2E_IDS.organization } },
          code: facility.code,
          name: facility.name,
          type: facility.type,
          status: FacilityStatus.ACTIVE,
        },
        create: {
          id: facility.id,
          organizationId: E2E_IDS.organization,
          code: facility.code,
          name: facility.name,
          type: facility.type,
          status: FacilityStatus.ACTIVE,
        },
      });
    }

    const userSeeds: Array<{
      id: string;
      email: string;
      name: string;
      role: string;
      facility: string;
    }> = [
      {
        id: E2E_IDS.adminUser,
        email: E2E_EMAILS.admin,
        name: 'Phase 8 Admin',
        role: 'PLATFORM_SUPER_ADMIN',
        facility: E2E_IDS.facilityA,
      },
      {
        id: E2E_IDS.donorUser,
        email: E2E_EMAILS.donor,
        name: 'Phase 8 Donor',
        role: 'DONOR',
        facility: E2E_IDS.facilityA,
      },
      {
        id: E2E_IDS.hospitalUser,
        email: E2E_EMAILS.hospital,
        name: 'Phase 8 Hospital Staff',
        role: 'HOSPITAL_STAFF',
        facility: E2E_IDS.facilityB,
      },
      {
        id: E2E_IDS.adminReportsUser,
        email: E2E_EMAILS.adminReports,
        name: 'Phase 8 Reports Admin',
        role: 'PLATFORM_SUPER_ADMIN',
        facility: E2E_IDS.facilityA,
      },
      {
        id: E2E_IDS.adminFulfilmentUser,
        email: E2E_EMAILS.adminFulfilment,
        name: 'Phase 8 Fulfilment Admin',
        role: 'PLATFORM_SUPER_ADMIN',
        facility: E2E_IDS.facilityA,
      },
    ];
    for (const user of userSeeds) {
      await prisma.user.upsert({
        where: { id: user.id },
        update: {
          email: user.email,
          name: user.name,
          passwordHash,
          status: UserStatus.ACTIVE,
          emailVerifiedAt: new Date(),
          failedLoginCount: 0,
          lockedUntilAt: null,
        },
        create: {
          id: user.id,
          email: user.email,
          name: user.name,
          passwordHash,
          status: UserStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      });
      if (user.role === 'PLATFORM_SUPER_ADMIN') {
        await assignGlobalRole(prisma, user.id, user.role);
      } else {
        await assignMembership(prisma, user.id, user.facility, user.role);
      }
    }

    await prisma.donorProfile.upsert({
      where: { id: E2E_IDS.donorProfile },
      update: {
        user: { connect: { id: E2E_IDS.donorUser } },
        publicCode: E2E_CODES.donor,
        name: 'Phase 8 Donor',
      },
      create: {
        id: E2E_IDS.donorProfile,
        userId: E2E_IDS.donorUser,
        publicCode: E2E_CODES.donor,
        name: 'Phase 8 Donor',
      },
    });

    const startsAt = new Date(Date.now() - 60 * 60 * 1000);
    const endsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await prisma.bloodDrive.upsert({
      where: { id: E2E_IDS.campaign },
      update: {
        facility: { connect: { id: E2E_IDS.facilityA } },
        createdBy: { connect: { id: E2E_IDS.adminUser } },
        name: 'Phase 8 E2E Donation Drive',
        description: 'Browser-test fixture campaign. Not a real donation event.',
        location: 'Isolated test facility',
        startsAt,
        endsAt,
        capacity: 20,
        targetUnits: 10,
        status: CampaignStatus.PUBLISHED,
      },
      create: {
        id: E2E_IDS.campaign,
        facilityId: E2E_IDS.facilityA,
        name: 'Phase 8 E2E Donation Drive',
        description: 'Browser-test fixture campaign. Not a real donation event.',
        location: 'Isolated test facility',
        startsAt,
        endsAt,
        capacity: 20,
        targetUnits: 10,
        status: CampaignStatus.PUBLISHED,
        createdById: E2E_IDS.adminUser,
      },
    });

    await prisma.donation.upsert({
      where: { id: E2E_IDS.scheduledDonation },
      update: {
        publicCode: E2E_CODES.scheduledDonation,
        donorProfile: { connect: { id: E2E_IDS.donorProfile } },
        facility: { connect: { id: E2E_IDS.facilityA } },
        createdBy: { connect: { id: E2E_IDS.adminUser } },
        state: DonationState.SCHEDULED,
        scheduledFor: new Date(Date.now() + 24 * 60 * 60 * 1000),
        checkedInAt: null,
        collectedAt: null,
        volumeMl: null,
        bloodGroup: null,
      },
      create: {
        id: E2E_IDS.scheduledDonation,
        publicCode: E2E_CODES.scheduledDonation,
        donorProfileId: E2E_IDS.donorProfile,
        facilityId: E2E_IDS.facilityA,
        state: DonationState.SCHEDULED,
        scheduledFor: new Date(Date.now() + 24 * 60 * 60 * 1000),
        createdById: E2E_IDS.adminUser,
      },
    });

    await prisma.donation.upsert({
      where: { id: E2E_IDS.releasedDonation },
      update: {
        publicCode: E2E_CODES.releasedDonation,
        donorProfile: { connect: { id: E2E_IDS.donorProfile } },
        facility: { connect: { id: E2E_IDS.facilityA } },
        createdBy: { connect: { id: E2E_IDS.adminUser } },
        state: DonationState.RELEASED,
        scheduledFor: new Date(Date.now() - 24 * 60 * 60 * 1000),
        collectedAt: new Date(),
        bloodGroup: BloodGroup.A_POS,
      },
      create: {
        id: E2E_IDS.releasedDonation,
        publicCode: E2E_CODES.releasedDonation,
        donorProfileId: E2E_IDS.donorProfile,
        facilityId: E2E_IDS.facilityA,
        state: DonationState.RELEASED,
        scheduledFor: new Date(Date.now() - 24 * 60 * 60 * 1000),
        collectedAt: new Date(),
        bloodGroup: BloodGroup.A_POS,
        createdById: E2E_IDS.adminUser,
      },
    });

    await prisma.storageLocation.upsert({
      where: {
        facilityId_code: { facilityId: E2E_IDS.facilityA, code: E2E_CODES.storageLocation },
      },
      update: { name: 'Phase 8 Test Store', isActive: true },
      create: {
        id: E2E_IDS.storageLocation,
        facilityId: E2E_IDS.facilityA,
        code: E2E_CODES.storageLocation,
        name: 'Phase 8 Test Store',
        isActive: true,
      },
    });

    const componentType = await prisma.componentType.findUnique({ where: { code: 'RBC' } });
    if (!componentType) throw new Error('Seeded RBC component type is missing');

    for (const unit of [
      { id: E2E_IDS.unitA, code: E2E_CODES.unitA },
      { id: E2E_IDS.unitB, code: E2E_CODES.unitB },
      { id: E2E_IDS.unitC, code: E2E_CODES.unitC },
    ]) {
      const data: Prisma.BloodComponentUnitUncheckedCreateInput = {
        id: unit.id,
        publicCode: unit.code,
        donationId: E2E_IDS.releasedDonation,
        componentTypeId: componentType.id,
        facilityId: E2E_IDS.facilityA,
        storageLocationId: E2E_IDS.storageLocation,
        bloodGroup: BloodGroup.A_POS,
        state: UnitState.AVAILABLE,
        volumeMl: 300,
        collectionAt: new Date(),
        processedAt: new Date(),
        releasedAt: new Date(),
        expiresAt: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000),
      };
      await prisma.bloodComponentUnit.upsert({
        where: { id: unit.id },
        update: {
          publicCode: unit.code,
          donation: { connect: { id: data.donationId } },
          componentType: { connect: { id: data.componentTypeId } },
          facility: { connect: { id: data.facilityId } },
          storageLocation: { connect: { id: E2E_IDS.storageLocation } },
          bloodGroup: data.bloodGroup,
          state: data.state,
          volumeMl: data.volumeMl,
          collectionAt: data.collectionAt,
          processedAt: data.processedAt,
          releasedAt: data.releasedAt,
          expiresAt: data.expiresAt,
          discardedAt: null,
          recalledAt: null,
          receivedAt: null,
          issuedAt: null,
        },
        create: data,
      });
    }

    // NON-CLINICAL TEST FIXTURE ONLY. The isolated database is the sole consumer.
    const ruleSet = await prisma.compatibilityRuleSet.upsert({
      where: { code_version: { code: E2E_CODES.ruleSet, version: '1' } },
      update: {
        id: E2E_IDS.ruleSet,
        name: 'NON-CLINICAL BROWSER TEST FIXTURE - NOT FOR CLINICAL USE',
        status: 'ACTIVE',
        isNonClinicalFixture: true,
        sourceReference: 'AUTOMATED_BROWSER_TEST_ONLY',
        approvedBy: 'AUTOMATED_TEST_ONLY',
        approvedAt: new Date(),
      },
      create: {
        id: E2E_IDS.ruleSet,
        code: E2E_CODES.ruleSet,
        version: '1',
        name: 'NON-CLINICAL BROWSER TEST FIXTURE - NOT FOR CLINICAL USE',
        status: 'ACTIVE',
        isNonClinicalFixture: true,
        sourceReference: 'AUTOMATED_BROWSER_TEST_ONLY',
        approvedBy: 'AUTOMATED_TEST_ONLY',
        approvedAt: new Date(),
        notes:
          'Isolated browser-test fixture. Not medically reviewed. Not for production matching.',
      },
    });
    await prisma.compatibilityRule.deleteMany({ where: { ruleSetId: ruleSet.id } });
    await prisma.compatibilityRule.create({
      data: {
        ruleSetId: ruleSet.id,
        componentTypeId: componentType.id,
        recipientBloodGroup: BloodGroup.A_POS,
        donorBloodGroup: BloodGroup.A_POS,
        isCompatible: true,
        priority: 1,
        notes: 'NON-CLINICAL browser-test fixture rule',
      },
    });
    const competingActiveRuleSets = await prisma.compatibilityRuleSet.count({
      where: { status: 'ACTIVE', id: { not: ruleSet.id } },
    });
    if (competingActiveRuleSets > 0) {
      throw new Error(
        `E2E_FIXTURE_GUARD: ${competingActiveRuleSets} active compatibility rule set(s) would make the browser fixture ambiguous`,
      );
    }

    await prisma.notification.upsert({
      where: {
        userId_dedupeKey: {
          userId: E2E_IDS.adminUser,
          dedupeKey: E2E_CODES.notification,
        },
      },
      update: {
        id: E2E_IDS.notification,
        title: 'Phase 8 browser smoke notification',
        body: 'Real notification fixture for browser workflow verification.',
        type: NotificationType.SYSTEM,
        priority: NotificationPriority.NORMAL,
        readAt: null,
        createdAt: new Date(Date.now() + 60_000),
      },
      create: {
        id: E2E_IDS.notification,
        userId: E2E_IDS.adminUser,
        facilityId: E2E_IDS.facilityA,
        dedupeKey: E2E_CODES.notification,
        title: 'Phase 8 browser smoke notification',
        body: 'Real notification fixture for browser workflow verification.',
        type: NotificationType.SYSTEM,
        priority: NotificationPriority.NORMAL,
        createdAt: new Date(Date.now() + 60_000),
      },
    });

    await seedTerminalFixtures(prisma, passwordHash);
  } finally {
    await prisma.$disconnect();
  }
}
