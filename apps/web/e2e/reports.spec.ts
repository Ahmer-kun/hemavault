import { expect, test } from '@playwright/test';
import { E2E_EMAILS } from './fixtures';
import { signIn } from './helpers';

test.describe('Analytics and reports', () => {
  test('renders scoped analytics and downloads a real CSV export', async ({ page }) => {
    await signIn(page, E2E_EMAILS.adminReports);
    await page.goto('/reports');

    await expect(page.getByRole('heading', { name: 'Reports and analytics' })).toBeVisible();
    await expect(page.getByText('Available units').first()).toBeVisible();
    await expect(page.getByText(/Scope:/).first()).toBeVisible();

    await page.getByRole('tab', { name: 'Exports' }).click();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download CSV' }).first().click();
    const download = await downloadPromise;

    expect(download.suggestedFilename().toLowerCase()).toMatch(/\.csv$/);
    await expect(page.getByText(/downloaded/i).first()).toBeVisible();
  });
});
