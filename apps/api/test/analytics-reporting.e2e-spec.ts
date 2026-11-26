import 'reflect-metadata';

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  BloodRequestStatus,
  ComponentCategory,
  DonationState,
  FacilityStatus,
  FacilityType,
  IssuanceStatus,
  MembershipStatus,
  OrganizationStatus,
  RequestUrgency,
  ReservationStatus,
  TransferStatus,
  UnitState,
  UserStatus,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/database/prisma.service';
import { EMAIL_PROVIDER, EmailProvider } from '../src/modules/auth/infrastructure/email-provider';
import { SESSION_COOKIE_NAME } from '../src/modules/auth/domain/auth.constants';
import { DevConsoleEmailProvider } from '../src/modules/auth/infrastructure/dev-email-provider';

/**
 * Phase 7 analytics and reporting against a real isolated PostgreSQL.
 *
 * The suite authenticates over HTTP (real sessions, cookies, RBAC guards) and
 * seeds domain fixtures through Prisma so it can assert exact aggregate values,
 * facility/organization isolation, CSV safety, audit logging, and read-only
 * behaviour.
 *
 * Safety: requires DATABASE_URL to point at an isolated local PostgreSQL URL.
 */

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  throw new Error(
    'Reporting e2e tests require DATABASE_URL (isolated local PostgreSQL). See .env.test.',
  );
}
assertSafeTestDatabase(DATABASE_URL);

function assertSafeTestDatabase(url: string): void {
  const lower = url.toLowerCase();
  if (lower.includes('supabase') || lower.includes('.supabase.co')) {
    throw new Error('Refusing to run reporting tests against a Supabase/shared database URL.');
  }
  if (!/localhost|127\.0\.0\.1|::1/.test(lower)) {
    throw new Error('Refusing to run reporting tests against a non-local database host.');
  }
}

const PASSWORD = 'correct-horse-battery-staple';
const EMAIL_DOMAIN = 'reporting-e2e-blood-ops.invalid';
const STAMP = `${Date.now().toString(36)}${randomUUID().slice(0, 4)}`.toUpperCase();
const RANGE = 'startDate=2026-03-01&endDate=2026-03-31';
const REPORTING_AUDIT_ACTION = 'REPORT_EXPORTED';

function makeEmail(label: string): string {
  return `${label}-${STAMP.toLowerCase()}@${EMAIL_DOMAIN}`;
}

function code(prefix: string, label: string): string {
  return `${prefix}-${STAMP}-${label}`.toUpperCase();
}

function sessionCookie(res: request.Response): string {
  const setCookie = res.headers['set-cookie'] as string[] | undefined;
  const pair = setCookie?.find((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`));
  if (!pair) throw new Error('session cookie not set');
  const separator = pair.indexOf(';');
  return separator >= 0 ? pair.slice(0, separator) : pair;
}

interface Credentials {
  cookie: string;
  csrf: string;
}

interface TestUser {
  id: string;
  email: string;
  auth: Credentials;
}

/** Minimal RFC 4180 parser: enough to assert exact exported columns. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += character;
      }
      continue;
    }
    if (character === '"') {
      quoted = true;
    } else if (character === ',') {
      row.push(cell);
      cell = '';
    } else if (character === '\r' && text[index + 1] === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      index += 1;
    } else if (character === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += character;
    }
  }

  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function csvHeader(text: string): string[] {
  return parseCsv(text)[0] ?? [];
}

function csvDataRows(text: string): string[][] {
  return parseCsv(text).slice(1);
}

/**
 * Audit metadata is canonicalised to a JSON string before persistence so the
 * hash chain stays stable. Accept both the serialized and object forms.
 */
function readAuditMetadata(value: unknown): Record<string, unknown> {
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

describe('Analytics and reporting (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let provider: DevConsoleEmailProvider;

  const organizationIds: string[] = [];
  const facilityIds: string[] = [];
  const memberUserIds: string[] = [];
  const donorUserIds: string[] = [];

  let orgAId = '';
  let orgBId = '';
  let facilityAId = '';
  let facilityBId = '';
  let facilityCId = '';
  let componentTypeId = '';

  let auditor: TestUser;
  let managerA: TestUser;
  let managerC: TestUser;
  let labStaff: TestUser;

  let donationA1Code = '';
  let donationA2Code = '';
  let donationA3Code = '';
  let donationC1Code = '';
  let requestA1Code = '';
  let requestA2Code = '';
  let requestC1Code = '';
  let issuanceA1Code = '';
  let issuanceA2Code = '';
  let transferA1Code = '';
  let unitA1Code = '';
  let unitA3Code = '';
  let unitA6Code = '';
  let unitC1Code = '';

  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    provider = app.get<EmailProvider>(EMAIL_PROVIDER) as DevConsoleEmailProvider;

    // ---- Organizations and facilities -------------------------------------
    const orgA = await prisma.organization.create({
      data: {
        code: code('E2EORG', 'A'),
        name: 'Reporting E2E Org A',
        status: OrganizationStatus.ACTIVE,
      },
    });
    orgAId = orgA.id;
    organizationIds.push(orgAId);

    const orgB = await prisma.organization.create({
      data: {
        code: code('E2EORG', 'B'),
        name: 'Reporting E2E Org B',
        status: OrganizationStatus.ACTIVE,
      },
    });
    orgBId = orgB.id;
    organizationIds.push(orgBId);

    const facilityA = await prisma.facility.create({
      data: {
        organizationId: orgAId,
        code: code('E2EFAC', 'A'),
        name: 'Reporting Facility A',
        type: FacilityType.BLOOD_BANK,
        status: FacilityStatus.ACTIVE,
      },
    });
    facilityAId = facilityA.id;
    facilityIds.push(facilityAId);

    const facilityB = await prisma.facility.create({
      data: {
        organizationId: orgAId,
        code: code('E2EFAC', 'B'),
        name: 'Reporting Facility B (empty)',
        type: FacilityType.HOSPITAL,
        status: FacilityStatus.ACTIVE,
      },
    });
    facilityBId = facilityB.id;
    facilityIds.push(facilityBId);

    const facilityC = await prisma.facility.create({
      data: {
        organizationId: orgBId,
        code: code('E2EFAC', 'C'),
        name: 'Reporting Facility C (other org)',
        type: FacilityType.BLOOD_BANK,
        status: FacilityStatus.ACTIVE,
      },
    });
    facilityCId = facilityC.id;
    facilityIds.push(facilityCId);

    // ---- Reference data ----------------------------------------------------
    const componentType = await prisma.componentType.create({
      data: {
        code: code('E2E-RBC', 'TYPE'),
        name: 'E2E Red Cells, Leuko',
        category: ComponentCategory.RED_CELLS,
        isActive: true,
      },
    });
    componentTypeId = componentType.id;

    // ---- Users, roles, and real sessions ----------------------------------
    auditor = await createVerifiedUser('auditor');
    managerA = await createVerifiedUser('manager-a');
    managerC = await createVerifiedUser('manager-c');
    labStaff = await createVerifiedUser('lab-staff');

    await assignGlobalRole(auditor.id, 'AUDITOR');
    await assignFacilityRole(managerA.id, facilityAId, 'FACILITY_MANAGER');
    await assignFacilityRole(managerA.id, facilityBId, 'FACILITY_MANAGER');
    await assignFacilityRole(managerC.id, facilityCId, 'FACILITY_MANAGER');
    await assignFacilityRole(labStaff.id, facilityAId, 'LAB_STAFF');

    auditor.auth = await login(auditor.email);
    managerA.auth = await login(managerA.email);
    managerC.auth = await login(managerC.email);
    labStaff.auth = await login(labStaff.email);

    // ---- Donor profiles and donations -------------------------------------
    const donorAUser = await createDirectUser('donor-a');
    const donorCUser = await createDirectUser('donor-c');

    const donorA = await prisma.donorProfile.create({
      data: {
        publicCode: code('E2EDONOR', 'A'),
        userId: donorAUser,
        name: 'Secret Donor Name A',
        bloodGroup: 'O_POS',
      },
    });
    const donorC = await prisma.donorProfile.create({
      data: {
        publicCode: code('E2EDONOR', 'C'),
        userId: donorCUser,
        name: 'Secret Donor Name C',
        bloodGroup: 'O_NEG',
      },
    });

    donationA1Code = code('E2EDON', 'A1');
    donationA2Code = code('E2EDON', 'A2');
    donationA3Code = code('E2EDON', 'A3');
    donationC1Code = code('E2EDON', 'C1');

    const donationA1 = await prisma.donation.create({
      data: {
        publicCode: donationA1Code,
        donorProfileId: donorA.id,
        facilityId: facilityAId,
        state: DonationState.RELEASED,
        scheduledFor: new Date('2026-03-02T10:00:00.000Z'),
        collectedAt: new Date('2026-03-02T10:00:00.000Z'),
        volumeMl: 450,
        bloodGroup: 'O_POS',
        createdAt: new Date('2026-03-02T10:00:00.000Z'),
      },
    });
    await prisma.donation.create({
      data: {
        publicCode: donationA2Code,
        donorProfileId: donorA.id,
        facilityId: facilityAId,
        state: DonationState.REJECTED,
        scheduledFor: new Date('2026-03-03T10:00:00.000Z'),
        collectedAt: new Date('2026-03-03T10:00:00.000Z'),
        volumeMl: null,
        bloodGroup: 'A_NEG',
        createdAt: new Date('2026-03-03T10:00:00.000Z'),
      },
    });
    await prisma.donation.create({
      data: {
        publicCode: donationA3Code,
        donorProfileId: donorA.id,
        facilityId: facilityAId,
        state: DonationState.COMPLETED,
        scheduledFor: new Date('2026-03-04T10:00:00.000Z'),
        collectedAt: new Date('2026-03-04T10:00:00.000Z'),
        volumeMl: 500,
        bloodGroup: 'O_POS',
        createdAt: new Date('2026-03-04T10:00:00.000Z'),
      },
    });
    const donationC1 = await prisma.donation.create({
      data: {
        publicCode: donationC1Code,
        donorProfileId: donorC.id,
        facilityId: facilityCId,
        state: DonationState.RELEASED,
        scheduledFor: new Date('2026-03-05T10:00:00.000Z'),
        collectedAt: new Date('2026-03-05T10:00:00.000Z'),
        volumeMl: 400,
        bloodGroup: 'O_NEG',
        createdAt: new Date('2026-03-05T10:00:00.000Z'),
      },
    });

    // ---- Blood requests ----------------------------------------------------
    requestA1Code = code('E2EREQ', 'A1');
    requestA2Code = code('E2EREQ', 'A2');
    requestC1Code = code('E2EREQ', 'C1');

    const requestA1 = await prisma.bloodRequest.create({
      data: {
        publicCode: requestA1Code,
        facilityId: facilityAId,
        urgency: RequestUrgency.EMERGENCY,
        status: BloodRequestStatus.APPROVED,
        requiredByAt: new Date('2026-03-07T10:00:00.000Z'),
        patientReferenceCode: 'PATIENT-SECRET-A1',
        operationalNotes: '=CMD("request-note")',
        emergencyEscalatedAt: new Date('2026-03-06T09:00:00.000Z'),
        submittedAt: new Date('2026-03-06T10:00:00.000Z'),
        approvedAt: new Date('2026-03-06T12:00:00.000Z'),
        createdAt: new Date('2026-03-06T09:30:00.000Z'),
        lines: {
          create: [
            {
              componentTypeId,
              bloodGroupRequired: 'O_POS',
              quantityRequested: 2,
              quantityReserved: 1,
              quantityIssued: 0,
            },
            {
              componentTypeId,
              bloodGroupRequired: 'O_POS',
              quantityRequested: 3,
              quantityReserved: 0,
              quantityIssued: 0,
            },
          ],
        },
      },
    });
    await prisma.bloodRequest.create({
      data: {
        publicCode: requestA2Code,
        facilityId: facilityAId,
        urgency: RequestUrgency.NORMAL,
        status: BloodRequestStatus.FULFILLED,
        submittedAt: new Date('2026-03-06T09:00:00.000Z'),
        approvedAt: new Date('2026-03-06T10:00:00.000Z'),
        fulfilledAt: new Date('2026-03-07T10:00:00.000Z'),
        createdAt: new Date('2026-03-06T08:55:00.000Z'),
        lines: {
          create: [
            {
              componentTypeId,
              bloodGroupRequired: 'O_POS',
              quantityRequested: 1,
              quantityReserved: 1,
              quantityIssued: 1,
            },
          ],
        },
      },
    });
    await prisma.bloodRequest.create({
      data: {
        publicCode: requestC1Code,
        facilityId: facilityCId,
        urgency: RequestUrgency.URGENT,
        status: BloodRequestStatus.DRAFT,
        patientReferenceCode: 'PATIENT-SECRET-C1',
        createdAt: new Date('2026-03-06T09:00:00.000Z'),
        lines: {
          create: [
            {
              componentTypeId,
              bloodGroupRequired: 'O_NEG',
              quantityRequested: 1,
              quantityReserved: 0,
              quantityIssued: 0,
            },
          ],
        },
      },
    });

    // ---- Inventory units ---------------------------------------------------
    unitA1Code = code('E2EUNIT', 'A1');
    unitA3Code = code('E2EUNIT', 'A3');
    const unitA2Code = code('E2EUNIT', 'A2');
    const unitA4Code = code('E2EUNIT', 'A4');
    const unitA5Code = code('E2EUNIT', 'A5');
    unitA6Code = `=${code('E2EUNIT', 'A6')}`;
    const unitA7Code = code('E2EUNIT', 'A7');
    const unitA8Code = code('E2EUNIT', 'A8');
    const unitA9Code = code('E2EUNIT', 'A9');
    const unitA10Code = code('E2EUNIT', 'A10');
    const unitA11Code = code('E2EUNIT', 'A11');
    const unitA12Code = code('E2EUNIT', 'A12');
    unitC1Code = code('E2EUNIT', 'C1');

    const unitCreatedAt = new Date('2026-03-05T08:00:00.000Z');
    const createUnit = async (
      publicCode: string,
      facilityId: string,
      donationId: string,
      state: UnitState,
      expiresInDays: number,
    ) =>
      prisma.bloodComponentUnit.create({
        data: {
          publicCode,
          donationId,
          componentTypeId,
          facilityId,
          bloodGroup: 'O_POS',
          state,
          volumeMl: 450,
          collectionAt: new Date(now - 20 * day),
          expiresAt: new Date(now + expiresInDays * day),
          createdAt: unitCreatedAt,
        },
      });

    await createUnit(unitA1Code, facilityAId, donationA1.id, UnitState.AVAILABLE, 10);
    await createUnit(unitA2Code, facilityAId, donationA1.id, UnitState.AVAILABLE, 60);
    await createUnit(unitA3Code, facilityAId, donationA1.id, UnitState.QUARANTINED, 5);
    await createUnit(unitA4Code, facilityAId, donationA1.id, UnitState.EXPIRED, -2);
    await createUnit(unitA5Code, facilityAId, donationA1.id, UnitState.ISSUED, 20);
    await createUnit(unitA6Code, facilityAId, donationA1.id, UnitState.ISSUED, 20);
    const unitA7 = await createUnit(
      unitA7Code,
      facilityAId,
      donationA1.id,
      UnitState.AVAILABLE,
      40,
    );
    const unitA8 = await createUnit(
      unitA8Code,
      facilityAId,
      donationA1.id,
      UnitState.AVAILABLE,
      40,
    );
    const unitA9 = await createUnit(unitA9Code, facilityAId, donationA1.id, UnitState.ISSUED, 15);
    const unitA10 = await createUnit(unitA10Code, facilityAId, donationA1.id, UnitState.ISSUED, 15);
    const unitA11 = await createUnit(unitA11Code, facilityAId, donationA1.id, UnitState.ISSUED, 15);
    const unitA12 = await createUnit(
      unitA12Code,
      facilityAId,
      donationA1.id,
      UnitState.TRANSFER_PENDING,
      50,
    );
    await createUnit(unitC1Code, facilityCId, donationC1.id, UnitState.AVAILABLE, 7);

    // Locked inventory claims: two distinct active unit claims in facility A.
    const reservation = await prisma.reservation.create({
      data: {
        facilityId: facilityAId,
        status: ReservationStatus.ACTIVE,
        expiresAt: new Date(now + 2 * day),
      },
    });
    await prisma.reservationItem.createMany({
      data: [
        { reservationId: reservation.id, unitId: unitA7.id, isActive: true },
        { reservationId: reservation.id, unitId: unitA8.id, isActive: true },
      ],
    });

    // ---- Issuances ---------------------------------------------------------
    issuanceA1Code = code('E2EISS', 'A1');
    issuanceA2Code = code('E2EISS', 'A2');
    await prisma.issuance.create({
      data: {
        publicCode: issuanceA1Code,
        facilityId: facilityAId,
        requestId: requestA1.id,
        status: IssuanceStatus.CONFIRMED,
        issuedAt: new Date('2026-03-07T11:00:00.000Z'),
        confirmedAt: new Date('2026-03-07T12:00:00.000Z'),
        destinationReference: '=CMD-DESTINATION',
        notes: '=CMD-ISSUANCE-NOTE',
        createdAt: new Date('2026-03-07T10:00:00.000Z'),
        items: {
          create: [
            { unitId: unitA9.id, issuedAt: new Date('2026-03-07T11:00:00.000Z') },
            { unitId: unitA10.id, issuedAt: new Date('2026-03-07T11:00:00.000Z') },
          ],
        },
      },
    });
    await prisma.issuance.create({
      data: {
        publicCode: issuanceA2Code,
        facilityId: facilityAId,
        status: IssuanceStatus.CANCELLED,
        cancelledAt: new Date('2026-03-07T13:00:00.000Z'),
        createdAt: new Date('2026-03-07T10:30:00.000Z'),
        items: {
          create: [{ unitId: unitA11.id }],
        },
      },
    });

    // ---- Transfers ---------------------------------------------------------
    transferA1Code = code('E2ETRF', 'A1');
    await prisma.transfer.create({
      data: {
        publicCode: transferA1Code,
        sourceFacilityId: facilityAId,
        destinationFacilityId: facilityBId,
        status: TransferStatus.REQUESTED,
        notes: '=CMD-TRANSFER-NOTE',
        requestedAt: new Date('2026-03-08T10:00:00.000Z'),
        createdAt: new Date('2026-03-08T10:00:00.000Z'),
        items: {
          create: [{ unitId: unitA12.id }],
        },
      },
    });
  }, 60_000);

  afterAll(async () => {
    if (!prisma) return;
    const orgIds = organizationIds.filter(Boolean);
    const facilities = facilityIds.filter(Boolean);
    const httpUserIds = memberUserIds.filter(Boolean);
    const donorUsers = donorUserIds.filter(Boolean);
    const users = [...httpUserIds, ...donorUsers];

    try {
      await prisma.auditEvent.deleteMany({
        where: {
          OR: [
            { actorUserId: { in: users } },
            { facilityId: { in: facilities } },
            { organizationId: { in: orgIds } },
          ],
        },
      });
      await prisma.issuanceItem.deleteMany({
        where: { issuance: { facilityId: { in: facilities } } },
      });
      await prisma.issuance.deleteMany({ where: { facilityId: { in: facilities } } });
      await prisma.transferItem.deleteMany({
        where: {
          transfer: {
            OR: [
              { sourceFacilityId: { in: facilities } },
              { destinationFacilityId: { in: facilities } },
            ],
          },
        },
      });
      await prisma.transfer.deleteMany({
        where: {
          OR: [
            { sourceFacilityId: { in: facilities } },
            { destinationFacilityId: { in: facilities } },
          ],
        },
      });
      await prisma.reservationItem.deleteMany({
        where: { reservation: { facilityId: { in: facilities } } },
      });
      await prisma.reservation.deleteMany({ where: { facilityId: { in: facilities } } });
      await prisma.bloodRequestLine.deleteMany({
        where: { request: { facilityId: { in: facilities } } },
      });
      await prisma.bloodRequest.deleteMany({ where: { facilityId: { in: facilities } } });
      await prisma.inventoryMovement.deleteMany({ where: { facilityId: { in: facilities } } });
      await prisma.bloodComponentUnit.deleteMany({ where: { facilityId: { in: facilities } } });
      await prisma.donation.deleteMany({ where: { facilityId: { in: facilities } } });
      await prisma.donorProfile.deleteMany({ where: { userId: { in: donorUsers } } });
      await prisma.facilityMembership.deleteMany({ where: { userId: { in: users } } });
      await prisma.userRole.deleteMany({ where: { userId: { in: users } } });
      await prisma.user.deleteMany({ where: { id: { in: users } } });
      await prisma.facility.deleteMany({ where: { id: { in: facilities } } });
      await prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
      await prisma.componentType.deleteMany({ where: { id: componentTypeId } });
    } finally {
      await app.close();
    }
  }, 60_000);

  const lastToken = (): string => {
    const last = provider.outbox[provider.outbox.length - 1];
    if (!last?.tokenValue) throw new Error('no email captured');
    return last.tokenValue;
  };

  async function createVerifiedUser(label: string): Promise<TestUser> {
    const email = makeEmail(label);
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email, password: PASSWORD })
      .expect(201);
    const token = lastToken();
    await request(app.getHttpServer())
      .post('/api/v1/auth/verify-email')
      .send({ token })
      .expect(200);
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    memberUserIds.push(user.id);
    return { id: user.id, email, auth: { cookie: '', csrf: '' } };
  }

  async function createDirectUser(label: string): Promise<string> {
    const user = await prisma.user.create({
      data: {
        email: makeEmail(label),
        passwordHash: 'not-used-by-reporting-tests',
        status: UserStatus.ACTIVE,
        emailVerifiedAt: new Date(),
      },
    });
    donorUserIds.push(user.id);
    return user.id;
  }

  async function login(email: string): Promise<Credentials> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    return { cookie: sessionCookie(res), csrf: res.body.data.csrfToken as string };
  }

  async function assignGlobalRole(userId: string, roleCode: string): Promise<void> {
    const role = await prisma.role.findUniqueOrThrow({ where: { code: roleCode } });
    await prisma.userRole.create({ data: { userId, roleId: role.id } });
  }

  async function assignFacilityRole(
    userId: string,
    facilityId: string,
    roleCode: string,
  ): Promise<void> {
    const role = await prisma.role.findUniqueOrThrow({ where: { code: roleCode } });
    await prisma.facilityMembership.create({
      data: {
        userId,
        facilityId,
        roleId: role.id,
        status: MembershipStatus.ACTIVE,
      },
    });
  }

  function get(path: string, auth?: Credentials): request.Test {
    const test = request(app.getHttpServer()).get(path);
    return auth ? test.set('Cookie', auth.cookie) : test;
  }

  // -------------------------------------------------------------------------
  // Authorization
  // -------------------------------------------------------------------------
  describe('authorization', () => {
    it('rejects unauthenticated analytics and export requests (401)', async () => {
      await get('/api/v1/analytics/summary').expect(401);
      await get('/api/v1/reports/donations').expect(401);
    });

    it('rejects authenticated users with no report permission (403)', async () => {
      await get('/api/v1/analytics/summary', labStaff.auth).expect(403);
      await get('/api/v1/analytics/donations', labStaff.auth).expect(403);
      await get('/api/v1/reports/donations', labStaff.auth).expect(403);
      await get('/api/v1/reports/transfers', labStaff.auth).expect(403);
    });

    it('allows a facility manager to read analytics for their own facilities', async () => {
      const res = await get(`/api/v1/analytics/summary?${RANGE}`, managerA.auth).expect(200);
      expect(res.body.data.scope.global).toBe(false);
      expect(res.body.data.scope.facilityIds.sort()).toEqual([facilityAId, facilityBId].sort());
    });

    it('masks an out-of-scope facility filter as 404 without leaking existence', async () => {
      const res = await get(
        `/api/v1/analytics/inventory?facilityId=${facilityCId}`,
        managerA.auth,
      ).expect(404);
      expect(res.body.error.code).toBe('REPORT_SCOPE_NOT_FOUND');

      const exportRes = await get(
        `/api/v1/reports/inventory?facilityId=${facilityCId}&${RANGE}`,
        managerA.auth,
      ).expect(404);
      expect(exportRes.body.error.code).toBe('REPORT_SCOPE_NOT_FOUND');
    });

    it('gives a global auditor unrestricted scope', async () => {
      const res = await get(`/api/v1/analytics/summary?${RANGE}`, auditor.auth).expect(200);
      expect(res.body.data.scope).toEqual({ global: true, facilityIds: null });
    });
  });

  // -------------------------------------------------------------------------
  // Analytics
  // -------------------------------------------------------------------------
  describe('analytics', () => {
    it('computes the scoped summary from authoritative inventory and transactions', async () => {
      const res = await get(`/api/v1/analytics/summary?${RANGE}`, managerA.auth).expect(200);
      const data = res.body.data;

      expect(data.donations).toMatchObject({
        totalDonations: 3,
        totalVolumeMl: 950,
        donationsWithVolume: 2,
        averageVolumeMl: 475,
        releasedCount: 1,
        rejectedCount: 1,
        completedCount: 1,
        collectionRate: 0.5,
      });
      expect(data.donations.byBloodGroup).toMatchObject({ O_POS: 2, A_NEG: 1 });
      expect(data.donations.trends).toEqual([
        { weekStart: '2026-03-02', donations: 3, volumeMl: 950 },
      ]);

      expect(data.requests).toMatchObject({
        totalRequests: 2,
        pending: 1,
        fulfilled: 1,
        emergencyEscalations: 1,
        averageTimeToApprovalHours: 1.5,
      });

      expect(data.fulfillment.issuances).toMatchObject({
        totalIssuances: 2,
        confirmedUnits: 2,
        cancelledUnits: 1,
        confirmationRate: 0.5,
      });
      expect(data.fulfillment.transfers).toMatchObject({
        totalTransfers: 1,
        completedTransfers: 0,
      });
      expect(data.fulfillment.transfers.byStatus.requested).toBe(1);

      expect(data.inventory.states).toMatchObject({
        available: 4,
        quarantined: 1,
        issued: 5,
        expired: 1,
        other: 1,
        total: 12,
      });
      expect(data.inventory.activeReservationClaims).toBe(2);
      expect(data.inventory.expiration).toMatchObject({
        windowDays: 30,
        eligibleUnits: 5,
        expiringUnits: 2,
        terminalExpired: 1,
      });
    });

    it('isolates facility and organization data for a scoped manager', async () => {
      const scoped = await get(
        `/api/v1/analytics/donations?facilityId=${facilityBId}&${RANGE}`,
        managerA.auth,
      ).expect(200);
      expect(scoped.body.data.totalDonations).toBe(0);
      expect(scoped.body.data.scope.facilityIds).toEqual([facilityBId]);

      const otherOrg = await get(`/api/v1/analytics/donations?${RANGE}`, managerC.auth).expect(200);
      expect(otherOrg.body.data.totalDonations).toBe(1);
      expect(otherOrg.body.data.totalVolumeMl).toBe(400);
      expect(otherOrg.body.data.scope.global).toBe(false);

      const global = await get(`/api/v1/analytics/donations?${RANGE}`, auditor.auth).expect(200);
      expect(global.body.data.totalDonations).toBe(4);
      expect(global.body.data.totalVolumeMl).toBe(1350);
    });

    it('applies an inclusive UTC calendar-day filter', async () => {
      const res = await get(
        `/api/v1/analytics/donations?startDate=2026-03-03&endDate=2026-03-03`,
        managerA.auth,
      ).expect(200);
      expect(res.body.data.totalDonations).toBe(1);
      expect(res.body.data.releasedCount).toBe(0);
      expect(res.body.data.rejectedCount).toBe(1);
      expect(res.body.data.range).toEqual({
        start: '2026-03-03T00:00:00.000Z',
        end: '2026-03-03T23:59:59.999Z',
      });
    });

    it('rejects invalid, reversed, oversized, and empty date ranges', async () => {
      for (const query of [
        'startDate=not-a-date',
        'startDate=2026-03-05&endDate=2026-03-01',
        'startDate=2024-01-01&endDate=2025-06-01',
        'startDate=',
      ]) {
        const res = await get(`/api/v1/analytics/donations?${query}`, managerA.auth).expect(400);
        expect(res.body.error.code).toBe('REPORT_DATE_RANGE_INVALID');
      }
    });

    it('returns request status, urgency, escalation, and approval-time metrics', async () => {
      const res = await get(`/api/v1/analytics/requests?${RANGE}`, managerA.auth).expect(200);
      const data = res.body.data;
      expect(data.totalRequests).toBe(2);
      expect(data.byStatus).toMatchObject({
        draft: 0,
        approved: 1,
        fulfilled: 1,
        submitted: 0,
      });
      expect(data.byUrgency).toEqual({
        normal: 1,
        urgent: 0,
        emergency: 1,
        critical: 0,
      });
      expect(data.averageTimeToApprovalHours).toBe(1.5);
    });

    it('returns issuance and transfer fulfillment metrics', async () => {
      const res = await get(`/api/v1/analytics/fulfillment?${RANGE}`, managerA.auth).expect(200);
      expect(res.body.data.issuances.byStatus).toEqual({
        created: 0,
        confirmed: 1,
        receivedByDestination: 0,
        cancelled: 1,
      });
      expect(res.body.data.issuances.duplicateUnitReferences).toBe(0);
      expect(res.body.data.transfers.byStatus.received).toBe(0);
    });

    it('returns a component breakdown and expiration snapshot', async () => {
      const res = await get(`/api/v1/analytics/inventory`, managerA.auth).expect(200);
      const data = res.body.data;
      expect(data.states.total).toBe(12);
      const component = (data.components as Array<Record<string, unknown>>).find(
        (row) => row['componentTypeId'] === componentTypeId,
      );
      expect(component).toMatchObject({
        available: 4,
        quarantined: 1,
        issued: 5,
        expired: 1,
        other: 1,
        total: 12,
      });
      expect(data.expiration.expiringUnits).toBe(2);
    });

    it('paginates the expiring-units window with bounded parameters', async () => {
      const first = await get(
        `/api/v1/analytics/expiring?days=30&limit=1&offset=0`,
        managerA.auth,
      ).expect(200);
      expect(first.body.data.pagination).toEqual({
        total: 2,
        limit: 1,
        offset: 0,
        hasMore: true,
      });
      expect(first.body.data.items).toHaveLength(1);
      expect(first.body.data.items[0].publicCode).toBe(unitA3Code);

      const second = await get(
        `/api/v1/analytics/expiring?days=30&limit=1&offset=1`,
        managerA.auth,
      ).expect(200);
      expect(second.body.data.items[0].publicCode).toBe(unitA1Code);
      expect(second.body.data.pagination.hasMore).toBe(false);

      const wider = await get(`/api/v1/analytics/expiring?days=60`, managerA.auth).expect(200);
      expect(wider.body.data.pagination.total).toBe(5);

      await get(`/api/v1/analytics/expiring?days=400`, managerA.auth).expect(400);
      await get(`/api/v1/analytics/expiring?limit=0`, managerA.auth).expect(400);
      await get(`/api/v1/analytics/expiring?limit=201`, managerA.auth).expect(400);
    });

    it('keeps analytics read-only', async () => {
      const before = await domainRowCounts();
      await get(`/api/v1/analytics/summary?${RANGE}`, managerA.auth).expect(200);
      await get(`/api/v1/analytics/inventory`, managerA.auth).expect(200);
      await get(`/api/v1/analytics/requests?${RANGE}`, managerA.auth).expect(200);
      await get(`/api/v1/analytics/fulfillment?${RANGE}`, managerA.auth).expect(200);
      await get(`/api/v1/analytics/expiring?days=30`, managerA.auth).expect(200);
      const after = await domainRowCounts();
      expect(after).toEqual(before);
    });
  });

  // -------------------------------------------------------------------------
  // CSV exports
  // -------------------------------------------------------------------------
  describe('CSV exports', () => {
    it('exports donations with headers, CRLF, escaped data, and no donor PII', async () => {
      const res = await get(`/api/v1/reports/donations?${RANGE}`, managerA.auth).expect(200);
      expect(res.headers['content-type']).toContain('text/csv');
      expect(res.headers['content-disposition']).toMatch(
        /^attachment; filename="donations-report-\d{8}\.csv"$/,
      );
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.headers['x-report-row-count']).toBe('3');

      expect(csvHeader(res.text)).toEqual([
        'donation_code',
        'state',
        'blood_group',
        'volume_ml',
        'collected_at',
        'created_at',
        'facility_code',
      ]);
      const rows = csvDataRows(res.text);
      expect(rows).toHaveLength(3);
      expect(rows.map((row) => row[0]).sort()).toEqual(
        [donationA1Code, donationA2Code, donationA3Code].sort(),
      );
      expect(rows[0]).toEqual([
        donationA1Code,
        'RELEASED',
        'O_POS',
        '450',
        '2026-03-02T10:00:00.000Z',
        '2026-03-02T10:00:00.000Z',
        code('E2EFAC', 'A'),
      ]);
      expect(res.text).toContain('\r\n');
      expect(res.text).not.toContain('Secret Donor Name');
      expect(res.text).not.toContain(EMAIL_DOMAIN);
      expect(res.text).not.toContain('donor');
    });

    it('exports inventory with formula-injection neutralisation and comma quoting', async () => {
      const res = await get(`/api/v1/reports/inventory?${RANGE}`, managerA.auth).expect(200);
      expect(res.headers['x-report-row-count']).toBe('12');
      const header = csvHeader(res.text);
      expect(header).toContain('unit_code');
      expect(header).toContain('component_name');
      const rows = csvDataRows(res.text);
      expect(rows).toHaveLength(12);

      const formulaRow = rows.find((row) => row[0] === `'${unitA6Code}`);
      expect(formulaRow).toBeDefined();
      expect(formulaRow?.[1]).toBe(code('E2E-RBC', 'TYPE'));
      expect(formulaRow?.[2]).toBe('E2E Red Cells, Leuko');
      expect(res.text).not.toContain(`\r\n${unitA6Code},`);

      for (const row of rows) {
        expect(row).toHaveLength(header.length);
        if (row[0]?.startsWith('=') || row[0]?.startsWith('+') || row[0]?.startsWith('@')) {
          throw new Error(`unsanitised formula cell in inventory export: ${row[0]}`);
        }
      }
    });

    it('exports requests without patient references or operational notes', async () => {
      const res = await get(`/api/v1/reports/requests?${RANGE}`, managerA.auth).expect(200);
      expect(res.headers['x-report-row-count']).toBe('2');
      expect(csvHeader(res.text)).toEqual([
        'request_code',
        'status',
        'urgency',
        'units_requested',
        'units_reserved',
        'units_issued',
        'required_by_at',
        'created_at',
        'fulfilled_at',
        'facility_code',
      ]);
      const rows = csvDataRows(res.text);
      expect(rows).toHaveLength(2);
      expect(rows.map((row) => row[0]).sort()).toEqual([requestA1Code, requestA2Code].sort());
      const approved = rows.find((row) => row[0] === requestA1Code);
      expect(approved).toBeDefined();
      expect(approved?.slice(1, 6)).toEqual(['APPROVED', 'EMERGENCY', '5', '1', '0']);
      expect(res.text).not.toContain('PATIENT-SECRET-A1');
      expect(res.text).not.toContain('PATIENT-SECRET-C1');
      expect(res.text).not.toContain('CMD("request-note")');
      expect(res.text).not.toContain('patient_reference_code');
    });

    it('exports issuances without destination references or notes', async () => {
      const res = await get(`/api/v1/reports/issuances?${RANGE}`, managerA.auth).expect(200);
      expect(res.headers['x-report-row-count']).toBe('2');
      expect(csvHeader(res.text)).toEqual([
        'issuance_code',
        'status',
        'item_count',
        'created_at',
        'issued_at',
        'confirmed_at',
        'cancelled_at',
        'facility_code',
      ]);
      const rows = csvDataRows(res.text);
      expect(rows.map((row) => row[0]).sort()).toEqual([issuanceA1Code, issuanceA2Code].sort());
      const confirmed = rows.find((row) => row[0] === issuanceA1Code);
      expect(confirmed?.slice(1, 3)).toEqual(['CONFIRMED', '2']);
      expect(res.text).not.toContain('CMD-DESTINATION');
      expect(res.text).not.toContain('CMD-ISSUANCE-NOTE');
      expect(res.text).not.toContain('destination_reference');
    });

    it('exports transfers without free-text notes', async () => {
      const res = await get(`/api/v1/reports/transfers?${RANGE}`, managerA.auth).expect(200);
      expect(res.headers['x-report-row-count']).toBe('1');
      expect(csvHeader(res.text)).toEqual([
        'transfer_code',
        'status',
        'item_count',
        'source_facility_code',
        'destination_facility_code',
        'requested_at',
        'dispatched_at',
        'received_at',
        'created_at',
      ]);
      const rows = csvDataRows(res.text);
      expect(rows[0]?.slice(0, 5)).toEqual([
        transferA1Code,
        'REQUESTED',
        '1',
        code('E2EFAC', 'A'),
        code('E2EFAC', 'B'),
      ]);
      expect(res.text).not.toContain('CMD-TRANSFER-NOTE');
      expect(res.text).not.toContain('notes');
    });

    it('returns a header-only CSV with row count zero for an empty dataset', async () => {
      const res = await get(
        `/api/v1/reports/donations?startDate=2025-01-01&endDate=2025-01-31`,
        managerA.auth,
      ).expect(200);
      expect(res.headers['x-report-row-count']).toBe('0');
      expect(csvDataRows(res.text)).toEqual([]);
      expect(res.text).toBe(
        'donation_code,state,blood_group,volume_ml,collected_at,created_at,facility_code\r\n',
      );
    });

    it('scopes exports to permitted facilities and organizations', async () => {
      const otherOrg = await get(`/api/v1/reports/donations?${RANGE}`, managerC.auth).expect(200);
      expect(otherOrg.headers['x-report-row-count']).toBe('1');
      expect(otherOrg.text).toContain(donationC1Code);
      expect(otherOrg.text).not.toContain(donationA1Code);

      const managerAScope = await get(`/api/v1/reports/donations?${RANGE}`, managerA.auth).expect(
        200,
      );
      expect(managerAScope.text).not.toContain(donationC1Code);

      const otherOrgInventory = await get(
        `/api/v1/reports/inventory?${RANGE}`,
        managerC.auth,
      ).expect(200);
      expect(otherOrgInventory.headers['x-report-row-count']).toBe('1');
      expect(otherOrgInventory.text).toContain(unitC1Code);
      expect(otherOrgInventory.text).not.toContain(unitA1Code);

      const global = await get(`/api/v1/reports/donations?${RANGE}`, auditor.auth).expect(200);
      expect(global.headers['x-report-row-count']).toBe('4');
      expect(global.text).toContain(donationA1Code);
      expect(global.text).toContain(donationC1Code);
    });

    it('rejects invalid date filters on exports before querying rows', async () => {
      const res = await get(
        `/api/v1/reports/inventory?startDate=2026-03-05&endDate=2026-03-01`,
        managerA.auth,
      ).expect(400);
      expect(res.body.error.code).toBe('REPORT_DATE_RANGE_INVALID');
    });
  });

  // -------------------------------------------------------------------------
  // Audit and read-only guarantees
  // -------------------------------------------------------------------------
  describe('audit trail', () => {
    it('records a REPORT_EXPORTED audit event for every export without PII', async () => {
      const events = await prisma.auditEvent.findMany({
        where: { action: REPORTING_AUDIT_ACTION, actorUserId: managerA.id },
        orderBy: { occurredAt: 'asc' },
      });
      expect(events.length).toBeGreaterThanOrEqual(5);
      const datasets = events.map(
        (event) => readAuditMetadata(event.metadata)['dataset'] as string,
      );
      expect(new Set(datasets)).toEqual(
        new Set(['donations', 'inventory', 'requests', 'issuances', 'transfers']),
      );
      for (const event of events) {
        expect(event.targetType).toBe('Report');
        const metadata = readAuditMetadata(event.metadata);
        expect(typeof metadata['rowCount']).toBe('number');
        expect(typeof metadata['startDate']).toBe('string');
        expect(typeof metadata['endDate']).toBe('string');
      }
      const serialized = JSON.stringify(events);
      expect(serialized).not.toContain('PATIENT-SECRET');
      expect(serialized).not.toContain('Secret Donor Name');
      expect(serialized).not.toContain(EMAIL_DOMAIN);
    });

    it('attributes audit events to the caller and requested facility', async () => {
      const events = await prisma.auditEvent.findMany({
        where: { action: REPORTING_AUDIT_ACTION, actorUserId: managerA.id },
      });
      expect(events.some((event) => event.facilityId === null)).toBe(true);
      expect(events.every((event) => event.requestId !== null)).toBe(true);
      expect(events.every((event) => event.ipAddress !== null)).toBe(true);
    });
  });

  async function domainRowCounts(): Promise<Record<string, number>> {
    const [donations, units, requests, issuances, transfers, reservations] = await Promise.all([
      prisma.donation.count({ where: { facilityId: { in: facilityIds } } }),
      prisma.bloodComponentUnit.count({ where: { facilityId: { in: facilityIds } } }),
      prisma.bloodRequest.count({ where: { facilityId: { in: facilityIds } } }),
      prisma.issuance.count({ where: { facilityId: { in: facilityIds } } }),
      prisma.transfer.count({
        where: {
          OR: [
            { sourceFacilityId: { in: facilityIds } },
            { destinationFacilityId: { in: facilityIds } },
          ],
        },
      }),
      prisma.reservation.count({ where: { facilityId: { in: facilityIds } } }),
    ]);
    return { donations, units, requests, issuances, transfers, reservations };
  }
});
