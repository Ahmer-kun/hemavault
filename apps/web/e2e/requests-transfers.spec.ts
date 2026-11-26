import { expect, test } from '@playwright/test';
import { E2E_CODES, E2E_EMAILS, E2E_IDS } from './fixtures';
import { apiGet, apiJson, apiMutate, signIn } from './helpers';

interface RequestView {
  id: string;
  publicCode: string;
  status: string;
}

interface TransferCreateResult {
  transfer: { id: string; publicCode: string; status: string };
}

test.describe('Request and transfer browser workflows', () => {
  test('creates, approves, and reserves an eligible unit for a request', async ({ page }) => {
    await signIn(page, E2E_EMAILS.adminFulfilment);
    await page.goto('/requests/new');

    await page.getByLabel('Requesting facility').selectOption(E2E_IDS.facilityA);
    await page.getByLabel('Component type').selectOption({ label: 'Red Blood Cells (RBC)' });
    await page.getByLabel('Quantity').fill('1');
    await page.getByLabel('Blood group required').selectOption('A_POS');
    await page.getByLabel('Operational notes').fill('Phase 8 browser workflow verification.');
    await page.getByRole('button', { name: 'Save draft' }).click();

    await expect(page).toHaveURL(/\/requests\/[0-9a-f-]+$/);
    const requestId = page.url().split('/').pop();
    if (!requestId) throw new Error('Request id missing from URL');
    await expect(page.getByRole('heading', { name: /^Request REQ-/ })).toBeVisible();

    await page.getByRole('button', { name: 'Submit for review', exact: true }).click();
    const submitDialog = page.getByRole('dialog', { name: 'Submit this request for review?' });
    await submitDialog.getByRole('button', { name: 'Submit for review' }).click();

    await expect
      .poll(async () => {
        const response = await apiGet(page, `/requests/${requestId}`);
        return response.ok() ? (await apiJson<RequestView>(response)).status : null;
      })
      .toBe('SUBMITTED');

    await page.getByRole('button', { name: 'Approve', exact: true }).click();
    const approveDialog = page.getByRole('dialog', { name: 'Approve this request?' });
    await approveDialog.getByRole('button', { name: 'Approve request' }).click();

    await expect
      .poll(async () => {
        const response = await apiGet(page, `/requests/${requestId}`);
        return response.ok() ? (await apiJson<RequestView>(response)).status : null;
      })
      .toBe('APPROVED');

    const matching = page.getByRole('heading', { name: 'Inventory matching' });
    await expect(matching).toBeVisible();
    const candidate = page
      .locator('label')
      .filter({ hasText: E2E_CODES.unitB })
      .locator('input[type="checkbox"]');
    await expect(candidate).toBeVisible();
    await candidate.check();
    await page.getByRole('button', { name: /Reserve selected/ }).click();

    const reserveDialog = page.getByRole('dialog', { name: 'Reserve selected units?' });
    await reserveDialog.getByRole('button', { name: 'Reserve units' }).click();

    await expect
      .poll(async () => {
        const response = await apiGet(page, `/requests/${requestId}/reservations`);
        return response.ok() ? (await response.text()).includes(E2E_IDS.unitB) : false;
      })
      .toBe(true);
  });

  test('creates and approves an inter-facility transfer', async ({ page }) => {
    await signIn(page, E2E_EMAILS.adminFulfilment);

    const created = await apiMutate(page, 'POST', '/transfers', {
      sourceFacilityId: E2E_IDS.facilityA,
      destinationFacilityId: E2E_IDS.facilityB,
      unitIds: [E2E_IDS.unitC],
      notes: 'Phase 8 browser workflow verification.',
    });
    expect(created.status()).toBe(201);
    const result = await apiJson<TransferCreateResult>(created);
    const transferId = result.transfer.id;
    expect(transferId).toBeTruthy();

    await page.goto(`/transfers/${transferId}`);
    await expect(page.getByRole('heading', { name: /^Transfer TRF-/ })).toBeVisible();

    await page.getByRole('button', { name: 'Approve transfer' }).click();
    const dialog = page.getByRole('dialog', { name: 'Approve this transfer?' });
    await dialog.getByRole('button', { name: 'Approve transfer' }).click();

    await expect
      .poll(async () => {
        const response = await apiGet(page, `/transfers/${transferId}`);
        if (!response.ok()) return null;
        const body = (await response.json()) as { data: { status: string } };
        return body.data.status;
      })
      .toBe('APPROVED');
    await expect(page.getByText('Approved', { exact: true }).first()).toBeVisible();
  });
});
