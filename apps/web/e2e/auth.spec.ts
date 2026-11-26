import { expect, test } from '@playwright/test';
import { E2E_EMAILS } from './fixtures';
import { expectNoBrowserStorage, expectSessionCookies, signIn, signOut } from './helpers';

test.describe('Authentication and session storage', () => {
  test('redirects an unauthenticated protected route to sign-in', async ({ page }) => {
    await page.goto('/inventory');

    await expect(page).toHaveURL(/\/sign-in\?from=/);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await expectNoBrowserStorage(page);
  });

  test('keeps the session HTTP-only and clears it on sign-out', async ({ page }) => {
    await signIn(page, E2E_EMAILS.admin);

    await expectSessionCookies(page);
    await expectNoBrowserStorage(page);
    await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();

    await signOut(page);

    await expect
      .poll(async () =>
        (await page.context().cookies()).some((cookie) => cookie.name === 'blood_ops_session'),
      )
      .toBe(false);
    await expectNoBrowserStorage(page);
  });

  test('ignores an external from parameter after sign-in', async ({ page }) => {
    await signIn(page, E2E_EMAILS.admin, 'https://evil.example/steal');

    await expect(page).toHaveURL('http://localhost:5173/');
    await expect(page.getByRole('heading', { name: /Welcome/ })).toBeVisible();
  });
});
