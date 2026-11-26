import 'reflect-metadata';

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/database/prisma.service';
import { EMAIL_PROVIDER, EmailProvider } from '../src/modules/auth/infrastructure/email-provider';
import { SESSION_COOKIE_NAME } from '../src/modules/auth/domain/auth.constants';
import { DevConsoleEmailProvider } from '../src/modules/auth/infrastructure/dev-email-provider';

const PASSWORD = 'correct-horse-battery-staple';
const EMAIL_DOMAIN = 'donor-e2e-blood-ops.invalid';
const stamp = Date.now().toString(36);
const makeEmail = (label: string): string => `${label}-${stamp}@${EMAIL_DOMAIN}`.toLowerCase();

function sessionCookie(res: request.Response): string {
  const setCookie = res.headers['set-cookie'] as string[] | undefined;
  const pair = setCookie?.find((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`));
  if (!pair) throw new Error('session cookie not set');
  const separator = pair.indexOf(';');
  return separator >= 0 ? pair.slice(0, separator) : pair;
}

function csrfOf(res: request.Response): string {
  return res.body.data.csrfToken as string;
}

interface Credentials {
  cookie: string;
  csrf: string;
}

const hour = 60 * 60 * 1000;
const iso = (ms: number): string => new Date(ms).toISOString();
const future = (hours: number): string => iso(Date.now() + hours * hour);

describe('donors, campaigns, and donation operations (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let provider: DevConsoleEmailProvider;

  const orgCodes: string[] = [];
  const facilityCodes: string[] = [];
  const orgAId: string[] = [];
  const orgBId: string[] = [];
  const facilityAId: string[] = [];
  const facilityBId: string[] = [];

  let superAdmin: { email: string; id: string };
  let superAdminAuth: Credentials;
  const managerA: { email: string; id: string } = { email: '', id: '' };
  const managerB: { email: string; id: string } = { email: '', id: '' };
  const donorA: { email: string; id: string } = { email: '', id: '' };
  const donorB: { email: string; id: string } = { email: '', id: '' };
  const donorC: { email: string; id: string } = { email: '', id: '' };
  const plainUser: { email: string; id: string } = { email: '', id: '' };
  const mixedAccessUser: { email: string; id: string } = { email: '', id: '' };
  const requestCreateOnlyUser: { email: string; id: string } = { email: '', id: '' };
  const requestReadOnlyUser: { email: string; id: string } = { email: '', id: '' };
  const customRoleCodes: string[] = [];

  const campaignA: string[] = [];
  const campaignB: string[] = [];
  const campaignC: string[] = [];
  const campaignD: string[] = [];
  const campaignX: string[] = [];
  const concurrencyCampaign: string[] = [];
  const registrationB: string[] = [];
  const donationA: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    provider = app.get<EmailProvider>(EMAIL_PROVIDER) as DevConsoleEmailProvider;
  });

  afterAll(async () => {
    const orgWhere = orgCodes.length ? `"code" IN ('${orgCodes.join("','")}')` : 'FALSE';
    const facilityWhere = facilityCodes.length
      ? `"code" IN ('${facilityCodes.join("','")}')`
      : 'FALSE';
    await prisma.$executeRawUnsafe(
      `DELETE FROM "AuditEvent" WHERE "actorUserId" IN (SELECT "id" FROM "User" WHERE "email" LIKE '%@${EMAIL_DOMAIN}');`,
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM "AuditEvent" WHERE "organizationId" IN (SELECT "id" FROM "Organization" WHERE ${orgWhere}) OR "facilityId" IN (SELECT "id" FROM "Facility" WHERE ${facilityWhere});`,
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM "DonationScreening" WHERE "donationId" IN (SELECT "id" FROM "Donation" WHERE "facilityId" IN (SELECT "id" FROM "Facility" WHERE ${facilityWhere}));`,
    );
    // ADR-015: released donations create inventory units; clean dependent rows before donations.
    const donationScope = `"donorProfileId" IN (SELECT "id" FROM "DonorProfile" WHERE "userId" IN (SELECT "id" FROM "User" WHERE "email" LIKE '%@${EMAIL_DOMAIN}')) OR "facilityId" IN (SELECT "id" FROM "Facility" WHERE ${facilityWhere})`;
    const unitScope = `"donationId" IN (SELECT "id" FROM "Donation" WHERE ${donationScope}) OR "facilityId" IN (SELECT "id" FROM "Facility" WHERE ${facilityWhere})`;
    await prisma.$executeRawUnsafe(
      `DELETE FROM "InventoryMovement" WHERE "unitId" IN (SELECT "id" FROM "BloodComponentUnit" WHERE ${unitScope});`,
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM "ReservationItem" WHERE "unitId" IN (SELECT "id" FROM "BloodComponentUnit" WHERE ${unitScope}) OR "reservationId" IN (SELECT "id" FROM "Reservation" WHERE "facilityId" IN (SELECT "id" FROM "Facility" WHERE ${facilityWhere}));`,
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM "Reservation" WHERE "facilityId" IN (SELECT "id" FROM "Facility" WHERE ${facilityWhere});`,
    );
    await prisma.$executeRawUnsafe(`DELETE FROM "BloodComponentUnit" WHERE ${unitScope};`);
    await prisma.$executeRawUnsafe(`DELETE FROM "Donation" WHERE ${donationScope};`);
    await prisma.$executeRawUnsafe(
      `DELETE FROM "CampaignRegistration" WHERE "campaignId" IN (SELECT "id" FROM "BloodDrive" WHERE "facilityId" IN (SELECT "id" FROM "Facility" WHERE ${facilityWhere})) OR "donorProfileId" IN (SELECT "id" FROM "DonorProfile" WHERE "userId" IN (SELECT "id" FROM "User" WHERE "email" LIKE '%@${EMAIL_DOMAIN}'));`,
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM "DonorDeferral" WHERE "donorProfileId" IN (SELECT "id" FROM "DonorProfile" WHERE "userId" IN (SELECT "id" FROM "User" WHERE "email" LIKE '%@${EMAIL_DOMAIN}'));`,
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM "DonorProfile" WHERE "userId" IN (SELECT "id" FROM "User" WHERE "email" LIKE '%@${EMAIL_DOMAIN}');`,
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM "BloodDrive" WHERE ${facilityWhere === 'FALSE' ? 'FALSE' : `"facilityId" IN (SELECT "id" FROM "Facility" WHERE ${facilityWhere})`};`,
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM "FacilityMembership" WHERE "userId" IN (SELECT "id" FROM "User" WHERE "email" LIKE '%@${EMAIL_DOMAIN}') OR "facilityId" IN (SELECT "id" FROM "Facility" WHERE ${facilityWhere});`,
    );
    await prisma.userRole.deleteMany({
      where: { user: { email: { endsWith: `@${EMAIL_DOMAIN}` } } },
    });
    await prisma.$executeRawUnsafe(`DELETE FROM "Facility" WHERE ${facilityWhere};`);
    await prisma.$executeRawUnsafe(`DELETE FROM "Organization" WHERE ${orgWhere};`);
    await prisma.user.deleteMany({ where: { email: { endsWith: `@${EMAIL_DOMAIN}` } } });
    if (customRoleCodes.length > 0) {
      await prisma.role.deleteMany({ where: { code: { in: customRoleCodes } } });
    }
    await app.close();
  });

  const lastToken = (): string => {
    const last = provider.outbox[provider.outbox.length - 1];
    if (!last?.tokenValue) throw new Error('no email captured');
    return last.tokenValue;
  };

  async function registerUser(email: string): Promise<{ token: string }> {
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email, password: PASSWORD })
      .expect(201);
    return { token: lastToken() };
  }

  async function verifiedUser(email: string): Promise<string> {
    const { token } = await registerUser(email);
    const verification = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-email')
      .send({ token });
    expect(verification.status).toBe(200);
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) throw new Error('user not created');
    return user.id;
  }

  async function login(email: string): Promise<Credentials> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    return { cookie: sessionCookie(res), csrf: csrfOf(res) };
  }

  const userCredentials = new Map<string, Credentials>();
  async function credentials(email: string): Promise<Credentials> {
    const cached = userCredentials.get(email);
    if (cached) return cached;
    const creds = await login(email);
    userCredentials.set(email, creds);
    return creds;
  }

  async function promoteGlobal(userId: string, roleCode: string): Promise<void> {
    const role = await prisma.role.findUnique({ where: { code: roleCode } });
    if (!role) throw new Error(`role ${roleCode} not seeded`);
    await prisma.userRole.create({
      data: { userId, roleId: role.id, assignedById: userId },
    });
  }

  async function addMember(facilityId: string, userId: string, role: string): Promise<void> {
    await request(app.getHttpServer())
      .post(`/api/v1/facilities/${facilityId}/members`)
      .set('Cookie', superAdminAuth.cookie)
      .set('x-csrf-token', superAdminAuth.csrf)
      .send({ userId, role })
      .expect(201);
  }

  async function createSinglePermissionMember(
    email: string,
    permissionCode: string,
  ): Promise<{ email: string; id: string }> {
    const id = await verifiedUser(email);
    const permission = await prisma.permission.findUnique({ where: { code: permissionCode } });
    if (!permission) throw new Error(`permission ${permissionCode} not seeded`);
    const roleCode = `E2E_SINGLE_${permissionCode.replace('.', '_')}_${stamp}`;
    const role = await prisma.role.create({
      data: {
        code: roleCode,
        name: `E2E ${permissionCode}`,
        description: 'Single-permission fixture for component-type authorization tests.',
        scope: 'FACILITY',
        isSystem: false,
      },
    });
    customRoleCodes.push(roleCode);
    await prisma.rolePermission.create({
      data: { roleId: role.id, permissionId: permission.id },
    });
    await prisma.facilityMembership.create({
      data: {
        userId: id,
        facilityId: facilityBId[0]!,
        roleId: role.id,
        assignedById: superAdmin.id,
      },
    });
    return { email, id };
  }

  async function createFacility(orgId: string, code: string, name: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/facilities')
      .set('Cookie', superAdminAuth.cookie)
      .set('x-csrf-token', superAdminAuth.csrf)
      .send({ organizationId: orgId, code, name, type: 'BLOOD_BANK' })
      .expect(201);
    const id = res.body.data.id as string;
    await request(app.getHttpServer())
      .patch(`/api/v1/facilities/${id}`)
      .set('Cookie', superAdminAuth.cookie)
      .set('x-csrf-token', superAdminAuth.csrf)
      .send({ status: 'ACTIVE' })
      .expect(200);
    return id;
  }

  async function donorCode(credentials: Credentials): Promise<string> {
    const res = await request(app.getHttpServer())
      .get('/api/v1/donors/me')
      .set('Cookie', credentials.cookie)
      .expect(200);
    return res.body.data.publicCode as string;
  }

  describe('platform setup', () => {
    it('bootstraps organizations, facilities, and staff members', async () => {
      superAdmin = { email: makeEmail('super'), id: '' };
      superAdmin.id = await verifiedUser(superAdmin.email);
      await promoteGlobal(superAdmin.id, 'PLATFORM_SUPER_ADMIN');
      superAdminAuth = await login(superAdmin.email);

      const orgCodeA = `E2EP3OA${stamp.toUpperCase()}`;
      orgCodes.push(orgCodeA);
      const orgA = await request(app.getHttpServer())
        .post('/api/v1/organizations')
        .set('Cookie', superAdminAuth.cookie)
        .set('x-csrf-token', superAdminAuth.csrf)
        .send({ code: orgCodeA, name: 'Meridian Regional Hospital' })
        .expect(201);
      orgAId.push(orgA.body.data.id as string);
      const facilityACode = `E2EP3FA${stamp.toUpperCase()}`;
      facilityCodes.push(facilityACode);
      facilityAId.push(
        await createFacility(orgAId[0]!, facilityACode, 'Meridian Central Blood Bank'),
      );

      const orgCodeB = `E2EP3OB${stamp.toUpperCase()}`;
      orgCodes.push(orgCodeB);
      const orgB = await request(app.getHttpServer())
        .post('/api/v1/organizations')
        .set('Cookie', superAdminAuth.cookie)
        .set('x-csrf-token', superAdminAuth.csrf)
        .send({ code: orgCodeB, name: 'Southside Clinic' })
        .expect(201);
      orgBId.push(orgB.body.data.id as string);
      const facilityBCode = `E2EP3FB${stamp.toUpperCase()}`;
      facilityCodes.push(facilityBCode);
      facilityBId.push(await createFacility(orgBId[0]!, facilityBCode, 'Southside Blood Bank'));

      managerA.email = makeEmail('managerA');
      managerA.id = await verifiedUser(managerA.email);
      await addMember(facilityAId[0]!, managerA.id, 'FACILITY_MANAGER');
      managerB.email = makeEmail('managerB');
      managerB.id = await verifiedUser(managerB.email);
      await addMember(facilityBId[0]!, managerB.id, 'FACILITY_MANAGER');

      plainUser.email = makeEmail('plain');
      plainUser.id = await verifiedUser(plainUser.email);

      // Inventory permission at A plus non-inventory membership at B reproduces
      // the membership-only authorization bypass regression.
      mixedAccessUser.email = makeEmail('mixedAccess');
      mixedAccessUser.id = await verifiedUser(mixedAccessUser.email);
      await addMember(facilityAId[0]!, mixedAccessUser.id, 'FACILITY_MANAGER');
      await addMember(facilityBId[0]!, mixedAccessUser.id, 'HOSPITAL_STAFF');

      // Single-permission fixtures prove that component-type reference data is
      // available to request creators/readers without granting inventory.read.
      const createOnly = await createSinglePermissionMember(
        makeEmail('requestCreateOnly'),
        'request.self.create',
      );
      requestCreateOnlyUser.email = createOnly.email;
      requestCreateOnlyUser.id = createOnly.id;
      const readOnly = await createSinglePermissionMember(
        makeEmail('requestReadOnly'),
        'request.read',
      );
      requestReadOnlyUser.email = readOnly.email;
      requestReadOnlyUser.id = readOnly.id;
    });
  });

  describe('donor self-service', () => {
    it('creates a donor profile on first access and updates it', async () => {
      donorA.email = makeEmail('donorA');
      donorA.id = await verifiedUser(donorA.email);
      const auth = await credentials(donorA.email);
      const me = await request(app.getHttpServer())
        .get('/api/v1/donors/me')
        .set('Cookie', auth.cookie)
        .expect(200);
      expect(me.body.data.publicCode).toMatch(/^D-[A-Z2-9]{10}$/);
      expect(me.body.data.name).toBeTruthy();
      const updated = await request(app.getHttpServer())
        .patch('/api/v1/donors/me')
        .set('Cookie', auth.cookie)
        .set('x-csrf-token', auth.csrf)
        .send({ name: 'Donor Alpha', bloodGroup: 'O_POS' })
        .expect(200);
      expect(updated.body.data.name).toBe('Donor Alpha');
      expect(updated.body.data.bloodGroup).toBe('O_POS');
      const history = await request(app.getHttpServer())
        .get('/api/v1/donors/me/donations')
        .set('Cookie', auth.cookie)
        .expect(200);
      expect(history.body.data.items).toEqual([]);
    });

    it('rejects staff-only donor routes for the donor', async () => {
      const auth = await credentials(donorA.email);
      const profile = await request(app.getHttpServer())
        .get('/api/v1/donors/me')
        .set('Cookie', auth.cookie)
        .expect(200);
      const id = profile.body.data.id as string;
      await request(app.getHttpServer())
        .get(`/api/v1/donors/${id}`)
        .set('Cookie', auth.cookie)
        .expect(403);
      await request(app.getHttpServer())
        .post('/api/v1/donations')
        .set('Cookie', auth.cookie)
        .set('x-csrf-token', auth.csrf)
        .send({ facilityId: facilityAId[0], donorProfileId: id })
        .expect(403);
      await request(app.getHttpServer())
        .get('/api/v1/donations')
        .set('Cookie', auth.cookie)
        .expect(403);
    });
  });

  describe('campaign lifecycle (staff)', () => {
    let managerAuth: Credentials;

    beforeAll(async () => {
      managerAuth = await credentials(managerA.email);
    });

    it('creates a draft campaign at an active facility', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/campaigns')
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({
          facilityId: facilityAId[0],
          name: 'Meridian Autumn Blood Drive',
          description: 'Main site collection week',
          startsAt: future(-1),
          endsAt: future(48),
          targetUnits: 60,
          capacity: 100,
        })
        .expect(201);
      expect(res.body.data.status).toBe('DRAFT');
      campaignA.push(res.body.data.id as string);
    });

    it('does not leak draft campaigns to donors', async () => {
      const auth = await credentials(donorA.email);
      const hidden = await request(app.getHttpServer())
        .get(`/api/v1/campaigns/${campaignA[0]}`)
        .set('Cookie', auth.cookie)
        .expect(404);
      expect(hidden.body.error.code).toBe('CAMPAIGN_NOT_FOUND');
      const list = await request(app.getHttpServer())
        .get('/api/v1/campaigns')
        .set('Cookie', auth.cookie)
        .expect(200);
      expect(list.body.data.items.map((c: { id: string }) => c.id)).not.toContain(campaignA[0]);
    });

    it('publishes the campaign and creates a second published campaign for check-in', async () => {
      const published = await request(app.getHttpServer())
        .post(`/api/v1/campaigns/${campaignA[0]}/publish`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .expect(200);
      expect(published.body.data.status).toBe('PUBLISHED');
      const res = await request(app.getHttpServer())
        .post('/api/v1/campaigns')
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({
          facilityId: facilityAId[0],
          name: 'Meridian Walk-In Week',
          startsAt: future(-1),
          endsAt: future(48),
          capacity: 10,
        })
        .expect(201);
      await request(app.getHttpServer())
        .post(`/api/v1/campaigns/${res.body.data.id}/publish`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .expect(200);
      campaignB.push(res.body.data.id as string);
    });

    it('allows a named PATCH and status transitions through PATCH', async () => {
      const managerLogin = await credentials(managerA.email);
      const renamed = await request(app.getHttpServer())
        .patch(`/api/v1/campaigns/${campaignA[0]}`)
        .set('Cookie', managerLogin.cookie)
        .set('x-csrf-token', managerLogin.csrf)
        .send({ description: 'Main site collection week (updated)' })
        .expect(200);
      expect(renamed.body.data.description).toBe('Main site collection week (updated)');
      const badState = await request(app.getHttpServer())
        .patch(`/api/v1/campaigns/${campaignA[0]}`)
        .set('Cookie', managerLogin.cookie)
        .set('x-csrf-token', managerLogin.csrf)
        .send({ status: 'DRAFT' })
        .expect(409);
      expect(badState.body.error.code).toBe('INVALID_CAMPAIGN_STATE');
    });
  });

  describe('donor campaign booking', () => {
    let donorAuth: Credentials;
    let managerAuth: Credentials;

    beforeAll(async () => {
      donorAuth = await credentials(donorA.email);
      managerAuth = await credentials(managerA.email);
    });

    it('lists only published campaigns for a donor and lets them book', async () => {
      const list = await request(app.getHttpServer())
        .get('/api/v1/campaigns')
        .set('Cookie', donorAuth.cookie)
        .expect(200);
      const ids = list.body.data.items.map((c: { id: string }) => c.id as string);
      expect(ids).toContain(campaignA[0]);
      const booking = await request(app.getHttpServer())
        .post(`/api/v1/campaigns/${campaignA[0]}/registrations`)
        .set('Cookie', donorAuth.cookie)
        .set('x-csrf-token', donorAuth.csrf)
        .expect(201);
      expect(booking.body.data.status).toBe('CONFIRMED');
      expect(booking.body.data.donor.publicCode).toMatch(/^D-/);
    });

    it("returns the signed-in donor's own registration after a page reload", async () => {
      const mine = await request(app.getHttpServer())
        .get(`/api/v1/campaigns/${campaignA[0]}/registrations/me`)
        .set('Cookie', donorAuth.cookie)
        .expect(200);
      expect(mine.body.data).toMatchObject({
        campaignId: campaignA[0],
        status: 'CONFIRMED',
        donor: { publicCode: expect.stringMatching(/^D-/) },
      });
    });

    it('returns null to a signed-in user with no donor registration', async () => {
      const mine = await request(app.getHttpServer())
        .get(`/api/v1/campaigns/${campaignA[0]}/registrations/me`)
        .set('Cookie', managerAuth.cookie)
        .expect(200);
      expect(mine.body.data).toBeNull();
    });

    it('requires authentication to read a own registration', async () => {
      await request(app.getHttpServer())
        .get(`/api/v1/campaigns/${campaignA[0]}/registrations/me`)
        .expect(401);
    });

    it('does not reveal an invisible campaign through own-registration lookup', async () => {
      const draft = await request(app.getHttpServer())
        .post('/api/v1/campaigns')
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({
          facilityId: facilityAId[0],
          name: 'Private Draft Drive',
          startsAt: future(1),
          endsAt: future(24),
        })
        .expect(201);
      const hidden = await request(app.getHttpServer())
        .get(`/api/v1/campaigns/${draft.body.data.id}/registrations/me`)
        .set('Cookie', donorAuth.cookie)
        .expect(404);
      expect(hidden.body.error.code).toBe('CAMPAIGN_NOT_FOUND');
    });

    it('rejects duplicate registrations for the same campaign', async () => {
      const auth = await credentials(donorA.email);
      const dup = await request(app.getHttpServer())
        .post(`/api/v1/campaigns/${campaignA[0]}/registrations`)
        .set('Cookie', auth.cookie)
        .set('x-csrf-token', auth.csrf)
        .expect(409);
      expect(dup.body.error.code).toBe('ALREADY_REGISTERED');
    });

    it('lets the donor cancel the registration', async () => {
      const auth = await credentials(donorA.email);
      const list = await request(app.getHttpServer())
        .get(`/api/v1/campaigns/${campaignA[0]}/registrations`)
        .set('Cookie', (await credentials(managerA.email)).cookie)
        .expect(200);
      const registrationId = (list.body.data as Array<{ id: string; status: string }>).find(
        (r) => r.status === 'CONFIRMED',
      )?.id;
      expect(registrationId).toBeTruthy();
      const cancelled = await request(app.getHttpServer())
        .delete(`/api/v1/campaigns/${campaignA[0]}/registrations/${registrationId}`)
        .set('Cookie', auth.cookie)
        .set('x-csrf-token', auth.csrf)
        .expect(200);
      expect(cancelled.body.data.status).toBe('CANCELLED');
    });

    it('blocked over-capacity bookings return CAMPAIGN_FULL', async () => {
      donorC.email = makeEmail('donorC');
      donorC.id = await verifiedUser(donorC.email);
      const cAuth = await credentials(donorC.email);
      const manager = await credentials(managerA.email);
      const small = await request(app.getHttpServer())
        .post('/api/v1/campaigns')
        .set('Cookie', manager.cookie)
        .set('x-csrf-token', manager.csrf)
        .send({
          facilityId: facilityAId[0],
          name: 'Small Capacity Drive',
          startsAt: future(-1),
          endsAt: future(24),
          capacity: 1,
        })
        .expect(201);
      campaignC.push(small.body.data.id as string);
      await request(app.getHttpServer())
        .post(`/api/v1/campaigns/${campaignC[0]}/publish`)
        .set('Cookie', manager.cookie)
        .set('x-csrf-token', manager.csrf)
        .expect(200);
      await request(app.getHttpServer())
        .post(`/api/v1/campaigns/${campaignC[0]}/registrations`)
        .set('Cookie', cAuth.cookie)
        .set('x-csrf-token', cAuth.csrf)
        .expect(201);
      const donor = await credentials(donorA.email);
      const full = await request(app.getHttpServer())
        .post(`/api/v1/campaigns/${campaignC[0]}/registrations`)
        .set('Cookie', donor.cookie)
        .set('x-csrf-token', donor.csrf)
        .expect(409);
      expect(full.body.error.code).toBe('CAMPAIGN_FULL');
    });

    it('admits exactly one of two concurrent donors to the final place', async () => {
      const manager = await credentials(managerA.email);
      const created = await request(app.getHttpServer())
        .post('/api/v1/campaigns')
        .set('Cookie', manager.cookie)
        .set('x-csrf-token', manager.csrf)
        .send({
          facilityId: facilityAId[0],
          name: 'Concurrent Capacity Drive',
          startsAt: future(-1),
          endsAt: future(24),
          capacity: 1,
        })
        .expect(201);
      const campaignId = created.body.data.id as string;
      concurrencyCampaign.push(campaignId);
      await request(app.getHttpServer())
        .post(`/api/v1/campaigns/${campaignId}/publish`)
        .set('Cookie', manager.cookie)
        .set('x-csrf-token', manager.csrf)
        .expect(200);

      const firstEmail = makeEmail('capacityRaceOne');
      const secondEmail = makeEmail('capacityRaceTwo');
      const firstDonor = { email: firstEmail, id: await verifiedUser(firstEmail) };
      const secondDonor = { email: secondEmail, id: await verifiedUser(secondEmail) };
      const firstAuth = await credentials(firstEmail);
      const secondAuth = await credentials(secondEmail);

      const [firstResult, secondResult] = await Promise.all([
        request(app.getHttpServer())
          .post(`/api/v1/campaigns/${campaignId}/registrations`)
          .set('Cookie', firstAuth.cookie)
          .set('x-csrf-token', firstAuth.csrf),
        request(app.getHttpServer())
          .post(`/api/v1/campaigns/${campaignId}/registrations`)
          .set('Cookie', secondAuth.cookie)
          .set('x-csrf-token', secondAuth.csrf),
      ]);

      expect([firstResult.status, secondResult.status].sort()).toEqual([201, 409]);
      const winner = firstResult.status === 201 ? firstDonor : secondDonor;
      const denied = firstResult.status === 201 ? secondResult : firstResult;
      expect(denied.body.error.code).toBe('CAMPAIGN_FULL');

      const activeRegistrations = await prisma.campaignRegistration.count({
        where: { campaignId, status: { not: 'CANCELLED' } },
      });
      expect(activeRegistrations).toBe(1);
      const allRegistrations = await prisma.campaignRegistration.count({ where: { campaignId } });
      expect(allRegistrations).toBe(1);

      const events = await prisma.auditEvent.findMany({
        where: {
          targetType: 'campaign',
          targetId: campaignId,
          action: 'campaign.registration_created',
        },
      });
      expect(events).toHaveLength(1);
      const event = events[0]!;
      expect(event.actorUserId).toBe(winner.id);
      expect(event.facilityId).toBe(facilityAId[0]);
      expect(event.requestId).toBeTruthy();
      const winnerProfile = await prisma.donorProfile.findUnique({ where: { userId: winner.id } });
      expect(winnerProfile).not.toBeNull();
      expect(JSON.parse(event.metadata as string)).toMatchObject({
        donorProfileId: winnerProfile!.id,
      });
    }, 30000);

    it('rejects booking a published campaign outside its window', async () => {
      const expired = await request(app.getHttpServer())
        .post('/api/v1/campaigns')
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({
          facilityId: facilityAId[0],
          name: 'Last Month Drive',
          startsAt: future(-72),
          endsAt: future(-48),
        })
        .expect(201);
      campaignX.push(expired.body.data.id as string);
      await request(app.getHttpServer())
        .post(`/api/v1/campaigns/${campaignX[0]}/publish`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .expect(200);
      const closed = await request(app.getHttpServer())
        .post(`/api/v1/campaigns/${campaignX[0]}/registrations`)
        .set('Cookie', donorAuth.cookie)
        .set('x-csrf-token', donorAuth.csrf)
        .expect(409);
      expect(closed.body.error.code).toBe('CAMPAIGN_WINDOW_CLOSED');
    });
  });

  describe('campaign check-in', () => {
    let donorAuth: Credentials;
    let managerAuth: Credentials;
    let donorCodeA: string;

    beforeAll(async () => {
      donorAuth = await credentials(donorA.email);
      managerAuth = await credentials(managerA.email);
      donorCodeA = await donorCode(donorAuth);
    });

    it('books campaign B and checks the donor in, creating a donation atomically', async () => {
      const booking = await request(app.getHttpServer())
        .post(`/api/v1/campaigns/${campaignB[0]}/registrations`)
        .set('Cookie', donorAuth.cookie)
        .set('x-csrf-token', donorAuth.csrf)
        .expect(201);
      registrationB.push(booking.body.data.id as string);

      const checkIn = await request(app.getHttpServer())
        .post(`/api/v1/campaigns/${campaignB[0]}/check-ins`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({ donorReference: donorCodeA })
        .expect(200);
      expect(checkIn.body.data.donation.state).toBe('CHECKED_IN');
      expect(checkIn.body.data.donation.campaign.name).toBe('Meridian Walk-In Week');
      expect(checkIn.body.data.registrationStatus).toBe('CHECKED_IN');
      donationA.push(checkIn.body.data.donation.id as string);

      const single = await request(app.getHttpServer())
        .get(`/api/v1/donations/${donationA[0]}`)
        .set('Cookie', managerAuth.cookie)
        .expect(200);
      expect(single.body.data.donor.publicCode).toBe(donorCodeA);
    });

    it('is idempotent on repeat check-in', async () => {
      const managerLogin = await credentials(managerA.email);
      const again = await request(app.getHttpServer())
        .post(`/api/v1/campaigns/${campaignB[0]}/check-ins`)
        .set('Cookie', managerLogin.cookie)
        .set('x-csrf-token', managerLogin.csrf)
        .send({ donorReference: donorCodeA })
        .expect(200);
      expect(again.body.data.donation.id).toBe(donationA[0]);
    });

    it('rejects check-in of an unregistered donor', async () => {
      const unregistered = await request(app.getHttpServer())
        .post(`/api/v1/campaigns/${campaignB[0]}/check-ins`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({ donorReference: 'D-ZZZZZZZZZZ' })
        .expect(404);
      expect(unregistered.body.error.code).toBe('DONOR_NOT_FOUND');
    });

    it('shows the campaign-linked donation in donor history', async () => {
      const history = await request(app.getHttpServer())
        .get('/api/v1/donors/me/donations')
        .set('Cookie', donorAuth.cookie)
        .expect(200);
      const ids = history.body.data.items.map((d: { id: string }) => d.id as string);
      expect(ids).toContain(donationA[0]);
    });
  });

  describe('donation operations (staff)', () => {
    let managerAuth: Credentials;
    let donorAuth: Credentials;
    let donorCodeA: string;

    beforeAll(async () => {
      managerAuth = await credentials(managerA.email);
      donorAuth = await credentials(donorA.email);
      donorCodeA = await donorCode(donorAuth);
    });

    it('creates a scheduled walk-in donation for a donor reference', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/donations')
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({ facilityId: facilityAId[0], donorReference: donorCodeA })
        .expect(201);
      expect(res.body.data.state).toBe('SCHEDULED');
      expect(res.body.data.publicCode).toMatch(/^DN-/);
      donationA.push(res.body.data.id as string);
    });

    it('checks in the walk-in donation idempotently', async () => {
      const first = await request(app.getHttpServer())
        .post(`/api/v1/donations/${donationA[1]}/check-in`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .expect(200);
      expect(first.body.data.state).toBe('CHECKED_IN');
      const second = await request(app.getHttpServer())
        .post(`/api/v1/donations/${donationA[1]}/check-in`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .expect(200);
      expect(second.body.data.id).toBe(donationA[1]);
    });

    it('collects with volume and verified blood group', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/donations/${donationA[1]}/collect`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({ volumeMl: 450, bloodGroup: 'O_POS' })
        .expect(200);
      expect(res.body.data.state).toBe('COLLECTED');
      expect(res.body.data.volumeMl).toBe(450);
      const missing = await request(app.getHttpServer())
        .post(`/api/v1/donations/${donationA[1]}/collect`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({ volumeMl: 450 })
        .expect(400);
      expect(missing.body.error.code).toBe('BLOOD_GROUP_REQUIRED');
    });

    it('enters screening from COLLECTED and quarantines on PASS', async () => {
      const screening = await request(app.getHttpServer())
        .post(`/api/v1/donations/${donationA[1]}/screen`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({ bloodGroup: 'O_POS', notes: 'repeat donor, asymptomatic' })
        .expect(200);
      expect(screening.body.data.state).toBe('SCREENING');
      expect(screening.body.data.screening.result).toBe('IN_PROGRESS');
      const passed = await request(app.getHttpServer())
        .post(`/api/v1/donations/${donationA[1]}/screen`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({ decision: 'PASS' })
        .expect(200);
      expect(passed.body.data.state).toBe('QUARANTINED');
      expect(passed.body.data.screening.result).toBe('PASS');
    });

    it('requires a decision while in SCREENING', async () => {
      const created = await request(app.getHttpServer())
        .post('/api/v1/donations')
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({ facilityId: facilityAId[0], donorReference: donorCodeA })
        .expect(201);
      const id = created.body.data.id as string;
      await request(app.getHttpServer())
        .post(`/api/v1/donations/${id}/check-in`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .expect(200);
      await request(app.getHttpServer())
        .post(`/api/v1/donations/${id}/collect`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({ volumeMl: 450, bloodGroup: 'A_POS' })
        .expect(200);
      await request(app.getHttpServer())
        .post(`/api/v1/donations/${id}/screen`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({ bloodGroup: 'A_POS' })
        .expect(200);
      const none = await request(app.getHttpServer())
        .post(`/api/v1/donations/${id}/screen`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({})
        .expect(400);
      expect(none.body.error.code).toBe('SCREEN_DECISION_REQUIRED');
    });

    it('releases a quarantined donation', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/donations/${donationA[1]}/release`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .expect(200);
      expect(res.body.data.state).toBe('RELEASED');
    });

    it('rejects transitions from an invalid state', async () => {
      const invalid = await request(app.getHttpServer())
        .post(`/api/v1/donations/${donationA[1]}/collect`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({ volumeMl: 400, bloodGroup: 'O_POS' })
        .expect(409);
      expect(invalid.body.error.code).toBe('INVALID_DONATION_STATE');
      const screenFromReleased = await request(app.getHttpServer())
        .post(`/api/v1/donations/${donationA[1]}/screen`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({ bloodGroup: 'O_POS' })
        .expect(409);
      expect(screenFromReleased.body.error.code).toBe('INVALID_DONATION_STATE');
    });

    it('rejects from SCREENING and from QUARANTINED', async () => {
      const screened = await request(app.getHttpServer())
        .post('/api/v1/donations')
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({ facilityId: facilityAId[0], donorReference: donorCodeA })
        .expect(201);
      const id = screened.body.data.id as string;
      await request(app.getHttpServer())
        .post(`/api/v1/donations/${id}/check-in`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .expect(200);
      await request(app.getHttpServer())
        .post(`/api/v1/donations/${id}/collect`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({ volumeMl: 450, bloodGroup: 'A_NEG' })
        .expect(200);
      await request(app.getHttpServer())
        .post(`/api/v1/donations/${id}/screen`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({ bloodGroup: 'A_NEG' })
        .expect(200);
      const rejectedFromScreening = await request(app.getHttpServer())
        .post(`/api/v1/donations/${id}/reject`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({ reasonCode: 'REACTIVE_TEST', reasonNote: 'positive on screening' })
        .expect(200);
      expect(rejectedFromScreening.body.data.state).toBe('REJECTED');
      expect(rejectedFromScreening.body.data.screening.result).toBe('REJECT');

      const unverified = await request(app.getHttpServer())
        .post('/api/v1/donations')
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({ facilityId: facilityAId[0], donorReference: donorCodeA })
        .expect(201);
      const id2 = unverified.body.data.id as string;
      await request(app.getHttpServer())
        .post(`/api/v1/donations/${id2}/check-in`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .expect(200);
      await request(app.getHttpServer())
        .post(`/api/v1/donations/${id2}/collect`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({ volumeMl: 450, bloodGroup: 'A_NEG' })
        .expect(200);
      await request(app.getHttpServer())
        .post(`/api/v1/donations/${id2}/screen`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({ bloodGroup: 'A_NEG' })
        .expect(200);
      await request(app.getHttpServer())
        .post(`/api/v1/donations/${id2}/screen`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({ decision: 'PASS' })
        .expect(200);
      const rejectedFromQuarantine = await request(app.getHttpServer())
        .post(`/api/v1/donations/${id2}/reject`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({ reasonCode: 'DISCARDED' })
        .expect(200);
      expect(rejectedFromQuarantine.body.data.state).toBe('REJECTED');
    });

    it('requires a reasonCode to reject', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/donations/${donationA[1]}/reject`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({})
        .expect(400);
      expect(res.body.error.code).toBe('REJECT_REASON_REQUIRED');
    });
  });

  describe('facility scope for donations and donors', () => {
    let managerAAuth: Credentials;
    let managerBAuth: Credentials;
    let donorBAuth: Credentials;
    let donorBCode: string;

    beforeAll(async () => {
      managerAAuth = await credentials(managerA.email);
      managerBAuth = await credentials(managerB.email);
      donorB.email = makeEmail('donorB');
      donorB.id = await verifiedUser(donorB.email);
      donorBAuth = await credentials(donorB.email);
      donorBCode = await donorCode(donorBAuth);
    });

    it('hides a donor not yet linked to the actor facility (404 mask)', async () => {
      const profile = await request(app.getHttpServer())
        .get('/api/v1/donors/me')
        .set('Cookie', donorBAuth.cookie)
        .expect(200);
      const donorBId = profile.body.data.id as string;
      const hidden = await request(app.getHttpServer())
        .get(`/api/v1/donors/${donorBId}`)
        .set('Cookie', managerAAuth.cookie)
        .expect(404);
      expect(hidden.body.error.code).toBe('DONOR_NOT_FOUND');
    });

    it('links donor visibility through donations at the actor facility', async () => {
      const created = await request(app.getHttpServer())
        .post('/api/v1/donations')
        .set('Cookie', managerBAuth.cookie)
        .set('x-csrf-token', managerBAuth.csrf)
        .send({ facilityId: facilityBId[0], donorReference: donorBCode })
        .expect(201);
      expect(created.body.data.publicCode).toMatch(/^DN-/);

      const profile = await request(app.getHttpServer())
        .get('/api/v1/donors/me')
        .set('Cookie', donorBAuth.cookie)
        .expect(200);
      const donorBId = profile.body.data.id as string;
      const stillHidden = await request(app.getHttpServer())
        .get(`/api/v1/donors/${donorBId}`)
        .set('Cookie', managerAAuth.cookie)
        .expect(404);
      expect(stillHidden.body.error.code).toBe('DONOR_NOT_FOUND');
      const visible = await request(app.getHttpServer())
        .get(`/api/v1/donors/${donorBId}`)
        .set('Cookie', managerBAuth.cookie)
        .expect(200);
      expect(visible.body.data.publicCode).toBe(donorBCode);
    });

    it('masks donations outside the actor facility as 404', async () => {
      const cross = await request(app.getHttpServer())
        .get(`/api/v1/donations/${donationA[0]}`)
        .set('Cookie', managerBAuth.cookie)
        .expect(404);
      expect(cross.body.error.code).toBe('DONATION_NOT_FOUND');
      const same = await request(app.getHttpServer())
        .get(`/api/v1/donations/${donationA[0]}`)
        .set('Cookie', managerAAuth.cookie)
        .expect(200);
      expect(same.body.data.id).toBe(donationA[0]);
    });

    it('enforces permission gates even with sessions (403)', async () => {
      const plain = await credentials(plainUser.email);
      await request(app.getHttpServer())
        .get('/api/v1/donations')
        .set('Cookie', plain.cookie)
        .expect(403);
      await request(app.getHttpServer())
        .get('/api/v1/donors?search=x')
        .set('Cookie', plain.cookie)
        .expect(403);
      await request(app.getHttpServer())
        .post('/api/v1/campaigns')
        .set('Cookie', plain.cookie)
        .set('x-csrf-token', plain.csrf)
        .send({ facilityId: facilityAId[0], name: 'Nope' })
        .expect(403);
    });
  });

  describe('deferrals gate booking and resolution', () => {
    let managerAuth: Credentials;
    let donorAuth: Credentials;
    let donorAId: string;

    beforeAll(async () => {
      managerAuth = await credentials(managerA.email);
      donorAuth = await credentials(donorA.email);
      const profile = await request(app.getHttpServer())
        .get('/api/v1/donors/me')
        .set('Cookie', donorAuth.cookie)
        .expect(200);
      donorAId = profile.body.data.id as string;
    });

    it('records a deferral and blocks new bookings', async () => {
      const deferral = await request(app.getHttpServer())
        .post(`/api/v1/donors/${donorAId}/deferrals`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({ reasonCode: 'RECENT_TATTOO', reasonNote: '8 weeks deferral' })
        .expect(201);
      expect(deferral.body.data.active).toBe(true);

      const newCampaign = await request(app.getHttpServer())
        .post('/api/v1/campaigns')
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({
          facilityId: facilityAId[0],
          name: 'Meridian Rebooking Drive',
          startsAt: future(-1),
          endsAt: future(48),
        })
        .expect(201);
      campaignD.push(newCampaign.body.data.id as string);
      await request(app.getHttpServer())
        .post(`/api/v1/campaigns/${campaignD[0]}/publish`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .expect(200);

      const blocked = await request(app.getHttpServer())
        .post(`/api/v1/campaigns/${campaignD[0]}/registrations`)
        .set('Cookie', donorAuth.cookie)
        .set('x-csrf-token', donorAuth.csrf)
        .expect(409);
      expect(blocked.body.error.code).toBe('DEFERRAL_ACTIVE');
    });

    it('resolves the deferral and permits booking again', async () => {
      const deferrals = await request(app.getHttpServer())
        .get(`/api/v1/donors/${donorAId}/deferrals`)
        .set('Cookie', managerAuth.cookie)
        .expect(200);
      const deferralId = (deferrals.body.data as Array<{ id: string }>)[0]?.id;
      expect(deferralId).toBeTruthy();
      await request(app.getHttpServer())
        .post(`/api/v1/donors/${donorAId}/deferrals/${deferralId}/resolve`)
        .set('Cookie', managerAuth.cookie)
        .set('x-csrf-token', managerAuth.csrf)
        .send({ resolutionNote: 'reassessed and cleared' })
        .expect(200);
      await request(app.getHttpServer())
        .post(`/api/v1/campaigns/${campaignD[0]}/registrations`)
        .set('Cookie', donorAuth.cookie)
        .set('x-csrf-token', donorAuth.csrf)
        .expect(201);
    });
  });

  describe('inventory read scope (HTTP)', () => {
    it('masks cross-facility inventory reads and limits unscoped lists to permitted facilities', async () => {
      const profile = await prisma.donorProfile.findFirst({ where: { userId: donorA.id } });
      const componentType = await prisma.componentType.findFirst({ where: { isActive: true } });
      expect(profile).not.toBeNull();
      expect(componentType).not.toBeNull();
      const donation = await prisma.donation.create({
        data: {
          publicCode: `DON-SCOPE-${stamp}`,
          donorProfileId: profile!.id,
          facilityId: facilityAId[0]!,
          state: 'RELEASED' as never,
          scheduledFor: new Date(),
          collectedAt: new Date(),
          bloodGroup: 'O_POS' as never,
        },
      });
      const unit = await prisma.bloodComponentUnit.create({
        data: {
          publicCode: `UNIT-SCOPE-${stamp}`,
          donationId: donation.id,
          componentTypeId: componentType!.id,
          facilityId: facilityAId[0]!,
          bloodGroup: 'O_POS' as never,
          state: 'AVAILABLE' as never,
          collectionAt: new Date(),
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      });

      const managerBAuth = await credentials(managerB.email);
      const managerAAuth = await credentials(managerA.email);

      const denied = await request(app.getHttpServer())
        .get(`/api/v1/inventory/units?facilityId=${facilityAId[0]}`)
        .set('Cookie', managerBAuth.cookie)
        .expect(404);
      expect(denied.body.error.code).toBe('INVENTORY_UNIT_NOT_FOUND');

      const deniedDetail = await request(app.getHttpServer())
        .get(`/api/v1/inventory/units/${unit.id}`)
        .set('Cookie', managerBAuth.cookie)
        .expect(404);
      expect(deniedDetail.body.error.code).toBe('INVENTORY_UNIT_NOT_FOUND');

      const scoped = await request(app.getHttpServer())
        .get('/api/v1/inventory/units')
        .set('Cookie', managerBAuth.cookie)
        .expect(200);
      expect((scoped.body.data as Array<{ id: string }>).map((row) => row.id)).not.toContain(
        unit.id,
      );

      const allowed = await request(app.getHttpServer())
        .get(`/api/v1/inventory/units?facilityId=${facilityAId[0]}`)
        .set('Cookie', managerAAuth.cookie)
        .expect(200);
      expect((allowed.body.data as Array<{ id: string }>).map((row) => row.id)).toContain(unit.id);
    });

    it('requires the target-facility permission, not only membership, for unit reads and mutations', async () => {
      const profile = await prisma.donorProfile.findFirst({ where: { userId: donorA.id } });
      const componentType = await prisma.componentType.findFirst({ where: { isActive: true } });
      expect(profile).not.toBeNull();
      expect(componentType).not.toBeNull();
      // Mixed scope: inventory permissions at A, non-inventory membership at B.
      const mixedAuth = await credentials(mixedAccessUser.email);
      const availableCount = (rows: Array<{ state: string; _count: { state: number } }>): number =>
        rows.find((row) => row.state === 'AVAILABLE')?._count.state ?? 0;
      const beforeSummary = await request(app.getHttpServer())
        .get('/api/v1/inventory/summary')
        .set('Cookie', mixedAuth.cookie)
        .expect(200);
      const beforeAvailable = availableCount(beforeSummary.body.data);
      const donation = await prisma.donation.create({
        data: {
          publicCode: `DON-SCOPE-B-${stamp}`,
          donorProfileId: profile!.id,
          facilityId: facilityBId[0]!,
          state: 'RELEASED' as never,
          scheduledFor: new Date(),
          collectedAt: new Date(),
          bloodGroup: 'O_POS' as never,
        },
      });
      const outOfScopeUnit = await prisma.bloodComponentUnit.create({
        data: {
          publicCode: `UNIT-SCOPE-B-${stamp}`,
          donationId: donation.id,
          componentTypeId: componentType!.id,
          facilityId: facilityBId[0]!,
          bloodGroup: 'O_POS' as never,
          state: 'AVAILABLE' as never,
          collectionAt: new Date(),
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      });
      const permittedDonation = await prisma.donation.create({
        data: {
          publicCode: `DON-SCOPE-A-${stamp}`,
          donorProfileId: profile!.id,
          facilityId: facilityAId[0]!,
          state: 'RELEASED' as never,
          scheduledFor: new Date(),
          collectedAt: new Date(),
          bloodGroup: 'O_POS' as never,
        },
      });
      const permittedUnit = await prisma.bloodComponentUnit.create({
        data: {
          publicCode: `UNIT-SCOPE-A-${stamp}`,
          donationId: permittedDonation.id,
          componentTypeId: componentType!.id,
          facilityId: facilityAId[0]!,
          bloodGroup: 'O_POS' as never,
          state: 'AVAILABLE' as never,
          collectionAt: new Date(),
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      });

      const deniedDetail = await request(app.getHttpServer())
        .get(`/api/v1/inventory/units/${outOfScopeUnit.id}`)
        .set('Cookie', mixedAuth.cookie)
        .expect(404);
      expect(deniedDetail.body.error.code).toBe('INVENTORY_UNIT_NOT_FOUND');

      await request(app.getHttpServer())
        .get(`/api/v1/inventory/units/${outOfScopeUnit.id}/movements`)
        .set('Cookie', mixedAuth.cookie)
        .expect(404);

      await request(app.getHttpServer())
        .get(`/api/v1/inventory/storage-locations?facilityId=${facilityBId[0]}`)
        .set('Cookie', mixedAuth.cookie)
        .expect(404);

      await request(app.getHttpServer())
        .post(`/api/v1/inventory/units/${outOfScopeUnit.id}/move`)
        .set('Cookie', mixedAuth.cookie)
        .set('x-csrf-token', mixedAuth.csrf)
        .send({ toState: 'QUARANTINED', movementType: 'STATE_CHANGE' })
        .expect(404);

      await request(app.getHttpServer())
        .post(`/api/v1/inventory/units/${outOfScopeUnit.id}/quarantine`)
        .set('Cookie', mixedAuth.cookie)
        .set('x-csrf-token', mixedAuth.csrf)
        .expect(404);

      await request(app.getHttpServer())
        .post(`/api/v1/inventory/units/${outOfScopeUnit.id}/discard`)
        .set('Cookie', mixedAuth.cookie)
        .set('x-csrf-token', mixedAuth.csrf)
        .send({ reason: 'scope regression' })
        .expect(404);

      await request(app.getHttpServer())
        .post('/api/v1/inventory/reconcile')
        .set('Cookie', mixedAuth.cookie)
        .set('x-csrf-token', mixedAuth.csrf)
        .send({ unitId: outOfScopeUnit.id, toState: 'QUARANTINED', reason: 'scope regression' })
        .expect(404);

      const afterSummary = await request(app.getHttpServer())
        .get('/api/v1/inventory/summary')
        .set('Cookie', mixedAuth.cookie)
        .expect(200);
      // Only the permitted facility's new AVAILABLE unit may affect the aggregate.
      expect(availableCount(afterSummary.body.data) - beforeAvailable).toBe(1);

      const expiring = await request(app.getHttpServer())
        .get('/api/v1/inventory/expiring?days=45')
        .set('Cookie', mixedAuth.cookie)
        .expect(200);
      const expiringRows = expiring.body.data as Array<{ id: string; facilityId: string }>;
      const expiringIds = expiringRows.map((row) => row.id);
      expect(expiringIds).toContain(permittedUnit.id);
      expect(expiringIds).not.toContain(outOfScopeUnit.id);
      expect(expiringRows.every((row) => row.facilityId === facilityAId[0])).toBe(true);

      const unchanged = await prisma.bloodComponentUnit.findUnique({
        where: { id: outOfScopeUnit.id },
      });
      expect(unchanged?.state).toBe('AVAILABLE');
    });
  });

  describe('component-type reference metadata', () => {
    it('requires authentication and request-facing permissions without exposing inventory data', async () => {
      await request(app.getHttpServer()).get('/api/v1/inventory/component-types').expect(401);

      const createOnlyAuth = await credentials(requestCreateOnlyUser.email);
      const readOnlyAuth = await credentials(requestReadOnlyUser.email);
      const plainAuth = await credentials(plainUser.email);

      const createOnly = await request(app.getHttpServer())
        .get('/api/v1/inventory/component-types')
        .set('Cookie', createOnlyAuth.cookie)
        .expect(200);
      const readOnly = await request(app.getHttpServer())
        .get('/api/v1/inventory/component-types')
        .set('Cookie', readOnlyAuth.cookie)
        .expect(200);
      const unrelated = await request(app.getHttpServer())
        .get('/api/v1/inventory/component-types')
        .set('Cookie', plainAuth.cookie)
        .expect(403);
      expect(unrelated.body.error.code).toBe('FORBIDDEN');

      const rows = createOnly.body.data as Array<Record<string, unknown>>;
      expect(rows.length).toBeGreaterThan(0);
      expect(readOnly.body.data).toEqual(createOnly.body.data);
      const allowedKeys = new Set([
        'id',
        'code',
        'name',
        'category',
        'description',
        'shelfLifeDays',
        'isActive',
        'createdAt',
        'updatedAt',
      ]);
      const forbiddenKeys = [
        'units',
        'unitCount',
        'stock',
        'quantity',
        'facilityId',
        'facility',
        'storageLocationId',
        'location',
        'movementId',
        'movements',
        'donationId',
        'donorId',
      ];
      for (const row of rows) {
        expect(Object.keys(row).every((key) => allowedKeys.has(key))).toBe(true);
        for (const key of forbiddenKeys) {
          expect(row).not.toHaveProperty(key);
        }
      }
    });
  });

  describe('audit trail for donation and campaign events', () => {
    it('records the full lifecycle with facility context', async () => {
      const events = await prisma.auditEvent.findMany({
        where: {
          facilityId: facilityAId[0],
          action: {
            in: [
              'campaign.created',
              'campaign.published',
              'campaign.registration_created',
              'campaign.registration_checked_in',
              'donation.created',
              'donation.collected',
              'donation.screening_started',
              'donation.quarantined',
              'donation.released',
              'donation.rejected',
            ],
          },
        },
      });
      const actions = new Set(events.map((e) => e.action));
      expect(actions).toContain('campaign.created');
      expect(actions).toContain('campaign.published');
      expect(actions).toContain('campaign.registration_created');
      expect(actions).toContain('campaign.registration_checked_in');
      expect(actions).toContain('donation.created');
      expect(actions).toContain('donation.collected');
      expect(actions).toContain('donation.screening_started');
      expect(actions).toContain('donation.quarantined');
      expect(actions).toContain('donation.released');
      expect(actions).toContain('donation.rejected');
      for (const event of events) {
        expect(event.hash).toMatch(/^[0-9a-f]{64}$/);
      }
      const deferralEvents = await prisma.auditEvent.findMany({
        where: {
          targetType: 'donor',
          action: { in: ['donor.deferral_created', 'donor.deferral_resolved'] },
        },
      });
      const deferralActions = new Set(deferralEvents.map((e) => e.action));
      expect(deferralActions).toContain('donor.deferral_created');
      expect(deferralActions).toContain('donor.deferral_resolved');
    });
  });
});
