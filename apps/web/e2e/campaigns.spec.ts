import { expect, test } from '@playwright/test';
import { E2E_EMAILS, E2E_IDS } from './fixtures';
import { signIn, signOut } from './helpers';

test.describe('Campaign registration and check-in', () => {
  test('registers a donor and lets staff check in that registration', async ({ page }) => {
    await signIn(page, E2E_EMAILS.donor);
    await page.goto(`/campaigns/${E2E_IDS.campaign}`);

    await expect(page.getByRole('heading', { name: 'Phase 8 E2E Donation Drive' })).toBeVisible();
    await page.getByRole('button', { name: 'Register for this drive' }).click();

    await expect(page.getByText('Your registration')).toBeVisible();
    await expect(page.getByText('Confirmed', { exact: true }).first()).toBeVisible();

    await signOut(page);
    await signIn(page, E2E_EMAILS.admin);
    await page.goto(`/campaigns/${E2E_IDS.campaign}`);

    await expect(page.getByRole('heading', { name: 'Registered donors' })).toBeVisible();
    const checkIn = page.getByRole('button', { name: 'Check in Phase 8 Donor' });
    await expect(checkIn).toBeVisible();
    await checkIn.click();

    await expect(page.getByText('Checked in', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Check in Phase 8 Donor' })).toHaveCount(0);
  });
});
