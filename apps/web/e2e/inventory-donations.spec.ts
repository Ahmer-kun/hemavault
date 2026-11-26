import { expect, test } from '@playwright/test';
import { E2E_CODES, E2E_EMAILS, E2E_IDS } from './fixtures';
import { apiGet, apiJson, signIn } from './helpers';

interface UnitView {
  id: string;
  publicCode: string;
  state: string;
}

interface MovementView {
  toState: string | null;
  movementType: string;
}

test.describe('Donation and inventory workflows', () => {
  test('checks in a scheduled donation through the detail page', async ({ page }) => {
    await signIn(page, E2E_EMAILS.admin);
    await page.goto(`/donations/${E2E_IDS.scheduledDonation}`);

    const heading = `Donation ${E2E_CODES.scheduledDonation}`;
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    await page.getByRole('button', { name: 'Check in donor' }).click();

    const dialog = page.getByRole('dialog', { name: 'Check in this donor?' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Check in donor' }).click();

    await expect
      .poll(async () => {
        const response = await apiGet(page, `/donations/${E2E_IDS.scheduledDonation}`);
        if (!response.ok()) return null;
        return (await apiJson<{ state: string }>(response)).state;
      })
      .toBe('CHECKED_IN');
    await expect(page.getByText('Checked in', { exact: true }).first()).toBeVisible();
  });

  test('quarantines a unit and records an immutable movement', async ({ page }) => {
    await signIn(page, E2E_EMAILS.admin);
    await page.goto(`/inventory/${E2E_IDS.unitA}`);

    await expect(page.getByRole('heading', { name: E2E_CODES.unitA })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Movement ledger' })).toBeVisible();

    await page.getByRole('button', { name: 'Quarantine', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Quarantine this unit?' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Quarantine unit' }).click();

    await expect
      .poll(async () => {
        const response = await apiGet(page, `/inventory/units/${E2E_IDS.unitA}`);
        if (!response.ok()) return null;
        return (await apiJson<UnitView>(response)).state;
      })
      .toBe('QUARANTINED');

    const movementsResponse = await apiGet(page, `/inventory/units/${E2E_IDS.unitA}/movements`);
    expect(movementsResponse.ok()).toBe(true);
    const movements = await apiJson<MovementView[]>(movementsResponse);
    expect(movements.some((movement) => movement.toState === 'QUARANTINED')).toBe(true);
    await expect(page.getByText('Quarantined', { exact: true }).first()).toBeVisible();
  });

  test('filters the inventory list to a live unit and opens its detail', async ({ page }) => {
    await signIn(page, E2E_EMAILS.admin);
    await page.goto('/inventory');

    await page.getByLabel('Search units').fill(E2E_CODES.unitC);
    const unitLink = page.getByRole('link', { name: E2E_CODES.unitC });
    await expect(unitLink).toBeVisible();
    await unitLink.click();

    await expect(page).toHaveURL(new RegExp(`/inventory/${E2E_IDS.unitC}$`));
    await expect(page.getByRole('heading', { name: E2E_CODES.unitC })).toBeVisible();
  });
});
