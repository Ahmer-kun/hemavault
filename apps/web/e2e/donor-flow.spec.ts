import { expect, test } from '@playwright/test';
import { e2ePassword, E2E_EMAILS, E2E_IDS } from './fixtures';
import { signIn, signOut } from './helpers';
import {
  createTerminalDb,
  enrolRegisteredDonor,
  setEmailVerificationToken,
} from './terminal-fixtures';

const VERIFICATION_TOKEN = 'phase8-terminal-verification-token';
const REGISTERED_DONOR_NAME = 'Phase 8 Terminal Registered Donor';

test('registers, verifies, books, checks in, and sees donation history', async ({ page }) => {
  const db = createTerminalDb();
  try {
    await page.goto('/register');
    await page.getByLabel('Email address').fill(E2E_EMAILS.terminalRegisteredDonor);
    await page.locator('input[name="new-password"]').fill(e2ePassword());
    await page.locator('input[name="confirm-password"]').fill(e2ePassword());
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();

    const userId = await enrolRegisteredDonor(db);
    expect(
      (await db.user.findUnique({ where: { id: userId }, select: { status: true } }))?.status,
    ).toBe('PENDING_VERIFICATION');
    await setEmailVerificationToken(db, userId, VERIFICATION_TOKEN);

    await page.goto(`/verify-email?token=${VERIFICATION_TOKEN}`);
    await expect(page.getByText('Email verified', { exact: true })).toBeVisible();
    await expect
      .poll(
        async () =>
          (await db.user.findUnique({ where: { id: userId }, select: { status: true } }))?.status,
      )
      .toBe('ACTIVE');
    expect(
      (
        await db.emailVerificationToken.findFirst({
          where: { userId },
          orderBy: { createdAt: 'desc' },
          select: { usedAt: true },
        })
      )?.usedAt,
    ).not.toBeNull();

    await signIn(page, E2E_EMAILS.terminalRegisteredDonor);
    await page.goto('/my-donations');
    await expect(page.getByRole('heading', { name: 'My donations' })).toBeVisible();

    await page.getByRole('button', { name: 'Edit my profile' }).click();
    const profileDialog = page.getByRole('dialog', { name: 'Edit my donor profile' });
    await profileDialog.getByLabel('Name').fill(REGISTERED_DONOR_NAME);
    await profileDialog.getByRole('button', { name: 'Save profile' }).click();
    await expect(page.getByText(REGISTERED_DONOR_NAME).first()).toBeVisible();

    const profile = await db.donorProfile.findUnique({
      where: { userId },
      select: { id: true, publicCode: true },
    });
    expect(profile).not.toBeNull();

    await page.goto(`/campaigns/${E2E_IDS.campaign}`);
    await page.getByRole('button', { name: 'Register for this drive' }).click();
    await expect(page.getByText('Your registration')).toBeVisible();
    await expect(page.getByText('Confirmed', { exact: true }).first()).toBeVisible();
    await expect
      .poll(
        async () =>
          (
            await db.campaignRegistration.findUnique({
              where: {
                campaignId_donorProfileId: {
                  campaignId: E2E_IDS.campaign,
                  donorProfileId: profile!.id,
                },
              },
              select: { status: true },
            })
          )?.status,
      )
      .toBe('CONFIRMED');

    await signOut(page);
    await signIn(page, E2E_EMAILS.admin);
    await page.goto(`/campaigns/${E2E_IDS.campaign}`);
    const checkIn = page.getByRole('button', { name: `Check in ${REGISTERED_DONOR_NAME}` });
    await expect(checkIn).toBeVisible();
    await checkIn.click();
    await expect
      .poll(
        async () =>
          (
            await db.campaignRegistration.findUnique({
              where: {
                campaignId_donorProfileId: {
                  campaignId: E2E_IDS.campaign,
                  donorProfileId: profile!.id,
                },
              },
              select: { status: true, checkedInAt: true },
            })
          )?.status,
      )
      .toBe('CHECKED_IN');
    expect(
      (
        await db.campaignRegistration.findUnique({
          where: {
            campaignId_donorProfileId: {
              campaignId: E2E_IDS.campaign,
              donorProfileId: profile!.id,
            },
          },
          select: { checkedInAt: true },
        })
      )?.checkedInAt,
    ).not.toBeNull();

    await page.goto('/donations/new');
    await page.getByLabel('Facility').selectOption(E2E_IDS.facilityA);
    await page.getByLabel('Donor public code').fill(profile!.publicCode);
    await page.getByRole('button', { name: 'Schedule donation' }).click();
    await expect(page).toHaveURL(/\/donations\/[0-9a-f-]+$/);
    const donationId = page.url().split('/').pop();
    if (!donationId) throw new Error('Donation id missing from URL');
    expect(
      (
        await db.donation.findUnique({
          where: { id: donationId },
          select: { donorProfileId: true, state: true },
        })
      )?.donorProfileId,
    ).toBe(profile!.id);

    await signOut(page);
    await signIn(page, E2E_EMAILS.terminalRegisteredDonor);
    await page.goto('/my-donations');
    const donation = await db.donation.findUnique({
      where: { id: donationId },
      select: { publicCode: true },
    });
    await expect(page.getByText(donation!.publicCode)).toBeVisible();
    await expect(page.getByText('Upcoming visits').first()).toBeVisible();
  } finally {
    await db.$disconnect();
  }
});
