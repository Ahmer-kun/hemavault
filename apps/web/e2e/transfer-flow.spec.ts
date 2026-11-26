import { expect, test } from '@playwright/test';
import { E2E_CODES, E2E_EMAILS, E2E_IDS } from './fixtures';
import { apiGet, apiJson, signIn, signOut } from './helpers';
import { createTerminalDb } from './terminal-fixtures';

interface TransferView {
  status: string;
}

interface UnitView {
  state: string;
}

test('dispatches a transfer and receives it into destination inventory', async ({ page }) => {
  const db = createTerminalDb();
  try {
    await signIn(page, E2E_EMAILS.adminFulfilment);
    await page.goto('/transfers/new');
    await page.getByLabel('Source facility').selectOption(E2E_IDS.facilityA);
    await page.getByLabel('Destination facility').selectOption(E2E_IDS.facilityB);
    await page
      .getByLabel('Transfer notes')
      .fill('Terminal browser transfer journey; no clinical use.');
    const unitChoice = page
      .locator('label')
      .filter({ hasText: E2E_CODES.terminalTransferUnit })
      .locator('input[type="checkbox"]');
    await expect(unitChoice).toBeVisible();
    await unitChoice.check();
    await page.getByRole('button', { name: 'Create transfer' }).click();
    await expect(page).toHaveURL(/\/transfers\/[0-9a-f-]+$/);
    const transferId = page.url().split('/').pop();
    if (!transferId) throw new Error('Transfer id missing from URL');

    await expect
      .poll(
        async () =>
          (await db.transfer.findUnique({ where: { id: transferId }, select: { status: true } }))
            ?.status,
      )
      .toBe('REQUESTED');
    expect(
      (
        await db.bloodComponentUnit.findUnique({
          where: { id: E2E_IDS.terminalTransferUnit },
          select: { state: true },
        })
      )?.state,
    ).toBe('TRANSFER_PENDING');

    await page.getByRole('button', { name: 'Approve transfer' }).click();
    await page
      .getByRole('dialog', { name: 'Approve this transfer?' })
      .getByRole('button', { name: 'Approve transfer' })
      .click();
    await expect
      .poll(
        async () =>
          (await db.transfer.findUnique({ where: { id: transferId }, select: { status: true } }))
            ?.status,
      )
      .toBe('APPROVED');

    await page.getByRole('button', { name: 'Pack units' }).click();
    await page
      .getByRole('dialog', { name: 'Mark transfer as packed?' })
      .getByRole('button', { name: 'Pack units' })
      .click();
    await expect
      .poll(
        async () =>
          (await db.transfer.findUnique({ where: { id: transferId }, select: { status: true } }))
            ?.status,
      )
      .toBe('PACKED');

    await page.getByRole('button', { name: 'Dispatch transfer' }).click();
    await page
      .getByRole('dialog', { name: 'Dispatch this transfer?' })
      .getByRole('button', { name: 'Dispatch transfer' })
      .click();
    await expect
      .poll(
        async () =>
          (await db.transfer.findUnique({ where: { id: transferId }, select: { status: true } }))
            ?.status,
      )
      .toBe('IN_TRANSIT');
    expect(
      (
        await db.bloodComponentUnit.findUnique({
          where: { id: E2E_IDS.terminalTransferUnit },
          select: { state: true },
        })
      )?.state,
    ).toBe('IN_TRANSIT');

    await signOut(page);
    await signIn(page, E2E_EMAILS.hospital);
    await page.goto(`/transfers/${transferId}`);
    await expect(page.getByRole('heading', { name: /^Transfer TRF-/ })).toBeVisible();
    await page.getByRole('button', { name: 'Receive transfer' }).click();
    await page
      .getByRole('dialog', { name: 'Receive this transfer?' })
      .getByRole('button', { name: 'Receive transfer' })
      .click();
    await expect
      .poll(
        async () =>
          (await db.transfer.findUnique({ where: { id: transferId }, select: { status: true } }))
            ?.status,
      )
      .toBe('RECEIVED');

    const unit = await db.bloodComponentUnit.findUnique({
      where: { id: E2E_IDS.terminalTransferUnit },
      select: { state: true, facilityId: true, receivedAt: true },
    });
    expect(unit?.state).toBe('RECEIVED');
    expect(unit?.facilityId).toBe(E2E_IDS.facilityB);
    expect(unit?.receivedAt).not.toBeNull();
    const receivedMovement = await db.inventoryMovement.findFirst({
      where: {
        unitId: E2E_IDS.terminalTransferUnit,
        transferId,
        toState: 'RECEIVED',
        toFacilityId: E2E_IDS.facilityB,
      },
      select: { id: true, fromFacilityId: true },
    });
    expect(receivedMovement?.id).toBeTruthy();
    expect(receivedMovement?.fromFacilityId).toBe(E2E_IDS.facilityA);
    expect(
      await db.inventoryMovement.count({
        where: { unitId: E2E_IDS.terminalTransferUnit, toState: 'AVAILABLE' },
      }),
    ).toBe(0);
    await expect
      .poll(
        async () =>
          (
            await db.auditEvent.findFirst({
              where: { action: 'transfer.received', targetId: transferId },
              select: { id: true },
            })
          )?.id,
      )
      .toBeTruthy();

    const transferResponse = await apiGet(page, `/transfers/${transferId}`);
    expect(transferResponse.ok()).toBe(true);
    expect((await apiJson<TransferView>(transferResponse)).status).toBe('RECEIVED');
    await expect(page.getByText('Received', { exact: true }).first()).toBeVisible();

    // Hospital staff have transfer.read but not inventory.read; the inventory
    // view must be checked with an authorized staff actor instead.
    await signOut(page);
    await signIn(page, E2E_EMAILS.adminFulfilment);
    const unitResponse = await apiGet(page, `/inventory/units/${E2E_IDS.terminalTransferUnit}`);
    expect(unitResponse.ok()).toBe(true);
    expect((await apiJson<UnitView>(unitResponse)).state).toBe('RECEIVED');
  } finally {
    await db.$disconnect();
  }
});
