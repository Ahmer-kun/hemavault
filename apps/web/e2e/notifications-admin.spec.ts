import { expect, test } from '@playwright/test';
import { E2E_EMAILS, E2E_IDS } from './fixtures';
import { signIn, signOut } from './helpers';

test.describe('Notifications and administration', () => {
  test('marks a live notification as read from the notification centre', async ({ page }) => {
    await signIn(page, E2E_EMAILS.admin);
    await page.goto('/notifications');

    const title = 'Phase 8 browser smoke notification';
    const item = page.locator('li').filter({ hasText: title }).first();
    await expect(item.getByText(title)).toBeVisible();
    await item.getByRole('button', { name: 'Mark as read' }).click();

    await expect(item.getByRole('button', { name: 'Mark as read' })).toHaveCount(0);
    await expect(item.getByText('Unread')).toHaveCount(0);
  });

  test('opens a facility detail page with live organization data', async ({ page }) => {
    await signIn(page, E2E_EMAILS.adminReports);
    await page.goto(`/admin/facilities/${E2E_IDS.facilityA}`);

    await expect(page.getByRole('heading', { name: 'Phase 8 Blood Bank' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Facility profile' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Members' })).toBeVisible();
  });

  test('revokes all sessions after the named confirmation', async ({ page }) => {
    await signIn(page, E2E_EMAILS.adminReports);
    await page.goto('/profile');

    await page.getByRole('button', { name: 'Sign out of all sessions' }).click();
    const dialog = page.getByRole('dialog', { name: 'Sign out of all sessions?' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Sign out everywhere' }).click();

    await expect(page).toHaveURL(/\/sign-in/);
    await expect
      .poll(async () =>
        (await page.context().cookies()).some((cookie) => cookie.name === 'blood_ops_session'),
      )
      .toBe(false);
  });

  test('ordinary sign-out remains available from the account menu', async ({ page }) => {
    await signIn(page, E2E_EMAILS.hospital);
    await expect(page.getByRole('heading', { name: /Welcome/ })).toBeVisible();
    await signOut(page);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  });
});
