import { expect, test } from '@playwright/test';
import { E2E_EMAILS } from './fixtures';
import { apiGet, signIn } from './helpers';

test.describe('Role-aware navigation', () => {
  test('shows administrator navigation and an operable skip link', async ({ page }) => {
    await signIn(page, E2E_EMAILS.admin);

    const navigation = page.getByRole('navigation', { name: 'Main navigation' });
    for (const label of [
      'Overview',
      'Requests',
      'Inventory',
      'Donations',
      'Donors',
      'Transfers',
      'Campaigns',
      'Notifications',
      'Reports',
      'Organizations',
      'Facilities',
      'Users',
    ]) {
      await expect(navigation.getByRole('link', { name: label, exact: true })).toBeVisible();
    }

    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeVisible();
  });

  test('opens, navigates from, and closes the mobile drawer', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await signIn(page, E2E_EMAILS.admin);

    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    const drawer = page.getByRole('dialog', { name: 'Navigation' });
    await expect(drawer).toBeVisible();
    await drawer.getByRole('link', { name: 'Inventory' }).click();

    await expect(page).toHaveURL(/\/inventory$/);
    await expect(drawer).toBeHidden();

    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    await expect(drawer).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
  });

  test('hides privileged affordances and blocks privileged APIs for a donor', async ({ page }) => {
    await signIn(page, E2E_EMAILS.donor);

    await expect(
      page
        .getByRole('navigation', { name: 'Main navigation' })
        .getByRole('link', { name: 'Inventory' }),
    ).toHaveCount(0);

    await page.goto('/admin/users');
    await expect(
      page.getByRole('heading', { name: 'You do not have access to this area' }),
    ).toBeVisible();

    const response = await apiGet(page, '/users');
    expect(response.status()).toBe(403);
  });
});
