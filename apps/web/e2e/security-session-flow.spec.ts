import { expect, test, type APIResponse, type BrowserContext, type Page } from '@playwright/test';
import { e2ePassword, E2E_EMAILS, E2E_IDS } from './fixtures';
import {
  apiGet,
  apiJson,
  apiPostWithoutCsrf,
  apiPublicPost,
  expectNoBrowserStorage,
  expectSessionCookies,
  signIn,
  signOut,
} from './helpers';
import {
  createTerminalDb,
  restoreUserPasswordHash,
  setPasswordResetToken,
  testTokenHash,
  userPasswordHash,
} from './terminal-fixtures';

const RESET_TOKEN = 'phase8-terminal-reset-token';
const RESET_PASSWORD = 'phase8-terminal-reset-password-2026';
const GENERIC_FORGOT_MESSAGE =
  'If an account exists for that email, a password reset link has been sent.';

async function signInWithPassword(page: Page, email: string, password: string): Promise<void> {
  await page.goto('/sign-in');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).not.toHaveURL(/\/sign-in/);
}

async function errorCode(response: APIResponse): Promise<string | undefined> {
  const body = (await response.json()) as { error?: { code?: unknown } };
  return typeof body.error?.code === 'string' ? body.error.code : undefined;
}

test('rejects invalid credentials, blocks CSRF-less mutations, and masks cross-facility inventory', async ({
  page,
}) => {
  const db = createTerminalDb();
  try {
    await page.goto('/sign-in');
    await page.getByLabel('Email address').fill(E2E_EMAILS.terminalLab);
    await page.getByLabel('Password').fill(`${e2ePassword()}-wrong`);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByText('Invalid email or password.')).toBeVisible();
    await expectNoBrowserStorage(page);

    await signIn(page, E2E_EMAILS.terminalLab);
    await expectSessionCookies(page);
    await expectNoBrowserStorage(page);
    expect((await apiGet(page, '/auth/me')).status()).toBe(200);

    const csrfFailure = await apiPostWithoutCsrf(page, '/auth/logout');
    expect(csrfFailure.status()).toBe(403);
    expect(await errorCode(csrfFailure)).toBe('CSRF_VIOLATION');
    expect((await apiGet(page, '/auth/me')).status()).toBe(200);

    const scoped = await apiGet(page, `/inventory/units?facilityId=${E2E_IDS.facilityA}`);
    expect(scoped.status()).toBe(200);
    const units = await apiJson<Array<{ id: string }>>(scoped);
    expect(units.some((unit) => unit.id === E2E_IDS.terminalRequestUnitA)).toBe(true);
    expect(units.some((unit) => unit.id === E2E_IDS.terminalScopeUnit)).toBe(false);

    const crossFacilityList = await apiGet(
      page,
      `/inventory/units?facilityId=${E2E_IDS.facilityB}`,
    );
    expect(crossFacilityList.status()).toBe(404);
    expect(await errorCode(crossFacilityList)).toBe('INVENTORY_UNIT_NOT_FOUND');

    const crossFacilityUnit = await apiGet(page, `/inventory/units/${E2E_IDS.terminalScopeUnit}`);
    expect(crossFacilityUnit.status()).toBe(404);
    expect(await errorCode(crossFacilityUnit)).toBe('INVENTORY_UNIT_NOT_FOUND');

    await signOut(page);
    expect((await apiGet(page, '/auth/me')).status()).toBe(401);

    await signIn(page, E2E_EMAILS.admin);
    const adminUnit = await apiGet(page, `/inventory/units/${E2E_IDS.terminalScopeUnit}`);
    expect(adminUnit.status()).toBe(200);
    expect((await apiJson<{ facilityId: string }>(adminUnit)).facilityId).toBe(E2E_IDS.facilityB);
  } finally {
    await db.$disconnect();
  }
});

test('resets a password through the UI, consumes the token once, and revokes old sessions', async ({
  browser,
  page,
}) => {
  const db = createTerminalDb();
  const userId = E2E_IDS.terminalLabUser;
  let originalHash: string | null = null;
  let liveContext: BrowserContext | null = null;
  try {
    originalHash = await userPasswordHash(db, userId);

    // A separate browser context holds a live session while the public reset
    // journey runs in the main page. PublicOnly correctly redirects signed-in
    // users away from the reset form, so the two contexts must stay separate.
    liveContext = await browser.newContext({ baseURL: 'http://localhost:5173' });
    const livePage = await liveContext.newPage();
    await signIn(livePage, E2E_EMAILS.terminalLab);
    expect((await apiGet(livePage, '/auth/me')).status()).toBe(200);

    await page.goto('/forgot-password');
    await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
    await page.getByLabel('Email address').fill(E2E_EMAILS.terminalLab);
    await page.getByRole('button', { name: 'Send reset instructions' }).click();
    await expect(page.getByText(GENERIC_FORGOT_MESSAGE)).toBeVisible();

    await page.goto('/forgot-password');
    await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
    await page.getByLabel('Email address').fill('phase8-nonexistent@blood-ops.invalid');
    await page.getByRole('button', { name: 'Send reset instructions' }).click();
    await expect(page.getByText(GENERIC_FORGOT_MESSAGE)).toBeVisible();

    const user = await db.user.findUnique({
      where: { email: E2E_EMAILS.terminalLab },
      select: { id: true },
    });
    expect(user?.id).toBe(userId);
    await setPasswordResetToken(db, userId, RESET_TOKEN);

    await page.goto(`/reset-password?token=${RESET_TOKEN}`);
    await expect(page.getByRole('heading', { name: 'Choose a new password' })).toBeVisible();
    await page.locator('input[type="password"]').nth(0).fill(RESET_PASSWORD);
    await page.locator('input[type="password"]').nth(1).fill(RESET_PASSWORD);
    await page.getByRole('button', { name: 'Update password' }).click();
    await expect(page.getByRole('heading', { name: 'Password updated' })).toBeVisible();

    await expect
      .poll(
        async () =>
          (
            await db.passwordResetToken.findFirst({
              where: { userId, tokenHash: testTokenHash(RESET_TOKEN) },
              select: { usedAt: true },
            })
          )?.usedAt,
      )
      .not.toBeNull();
    expect(
      (await db.user.findUnique({ where: { id: userId }, select: { passwordHash: true } }))
        ?.passwordHash,
    ).not.toBe(originalHash);
    expect(await db.session.count({ where: { userId, revokedAt: { not: null } } })).toBeGreaterThan(
      0,
    );
    expect(
      (
        await db.auditEvent.findFirst({
          where: { action: 'auth.password_reset', targetId: userId },
          select: { id: true },
        })
      )?.id,
    ).toBeTruthy();
    expect((await apiGet(livePage, '/auth/me')).status()).toBe(401);

    const replay = await apiPublicPost(page, '/auth/reset-password', {
      token: RESET_TOKEN,
      newPassword: RESET_PASSWORD,
    });
    expect(replay.status()).toBe(400);
    expect(await errorCode(replay)).toBe('INVALID_RESET_TOKEN');

    await signInWithPassword(page, E2E_EMAILS.terminalLab, RESET_PASSWORD);
    await expect(page.getByRole('heading', { name: /Welcome/ })).toBeVisible();
  } finally {
    if (liveContext) await liveContext.close();
    if (originalHash !== null) await restoreUserPasswordHash(db, userId, originalHash);
    await db.$disconnect();
  }
});
