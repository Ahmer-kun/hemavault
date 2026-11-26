import { expect, test } from '@playwright/test';
import { E2E_CODES, E2E_EMAILS, E2E_IDS } from './fixtures';
import { apiMutate, apiJson, signIn, signOut } from './helpers';
import { createTerminalDb, TERMINAL_REQUEST_MARKER } from './terminal-fixtures';

interface ReceiveResult {
  idempotent: boolean;
  issuance: { id: string; status: string };
}

test('creates, approves, reserves, issues, receives, and fulfils a hospital request', async ({
  page,
}) => {
  const db = createTerminalDb();
  const idempotencyKey = `phase8-terminal-receipt-${Date.now()}`;
  try {
    await signIn(page, E2E_EMAILS.hospital);
    await page.goto('/requests/new');
    await page.getByLabel('Requesting facility').selectOption(E2E_IDS.facilityB);
    await page.getByLabel('Component type').selectOption({ label: 'Red Blood Cells (RBC)' });
    await page.getByLabel('Quantity').fill('1');
    await page.getByLabel('Blood group required').selectOption('A_POS');
    await page
      .getByLabel('Operational notes')
      .fill(`Terminal browser fulfilment journey. ${TERMINAL_REQUEST_MARKER}`);
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page).toHaveURL(/\/requests\/[0-9a-f-]+$/);
    const requestId = page.url().split('/').pop();
    if (!requestId) throw new Error('Request id missing from URL');

    await page.getByRole('button', { name: 'Submit for review', exact: true }).click();
    await page
      .getByRole('dialog', { name: 'Submit this request for review?' })
      .getByRole('button', { name: 'Submit for review' })
      .click();
    await expect
      .poll(async () => (await db.bloodRequest.findUnique({ where: { id: requestId } }))?.status)
      .toBe('SUBMITTED');

    await signOut(page);
    await signIn(page, E2E_EMAILS.adminFulfilment);
    await page.goto(`/requests/${requestId}`);
    await page.getByRole('button', { name: 'Approve', exact: true }).click();
    await page
      .getByRole('dialog', { name: 'Approve this request?' })
      .getByRole('button', { name: 'Approve request' })
      .click();
    await expect
      .poll(async () => (await db.bloodRequest.findUnique({ where: { id: requestId } }))?.status)
      .toBe('APPROVED');

    await expect(page.getByRole('heading', { name: 'Inventory matching' })).toBeVisible();
    const candidate = page
      .locator('label')
      .filter({ hasText: E2E_CODES.terminalIsolationUnit })
      .locator('input[type="checkbox"]');
    await expect(candidate).toBeVisible();
    await candidate.check();
    await page.getByRole('button', { name: /Reserve selected/ }).click();
    await page
      .getByRole('dialog', { name: 'Reserve selected units?' })
      .getByRole('button', { name: 'Reserve units' })
      .click();
    await expect
      .poll(
        async () =>
          (
            await db.bloodComponentUnit.findUnique({
              where: { id: E2E_IDS.terminalIsolationUnit },
              select: { state: true },
            })
          )?.state,
      )
      .toBe('RESERVED');

    await page.getByRole('button', { name: 'Confirm', exact: true }).first().click();
    await page
      .getByRole('dialog', { name: 'Confirm reservation?' })
      .getByRole('button', { name: 'Confirm reservation' })
      .click();
    await expect
      .poll(
        async () =>
          (await db.reservation.findFirst({ where: { requestId }, select: { status: true } }))
            ?.status,
      )
      .toBe('CONFIRMED');

    await page.getByRole('button', { name: 'Create issuance' }).click();
    const issueDialog = page.getByRole('dialog', { name: 'Create issuance' });
    await issueDialog.getByLabel('Destination facility').selectOption(E2E_IDS.facilityA);
    await issueDialog
      .getByLabel('Pickup or carrier reference (optional)')
      .fill('P8 terminal carrier 1');
    await issueDialog.getByRole('button', { name: 'Create issuance' }).click();
    await expect
      .poll(
        async () =>
          (
            await db.issuance.findFirst({
              where: { requestId },
              select: { status: true },
            })
          )?.status,
      )
      .toBe('CREATED');
    const issuance = await db.issuance.findFirst({
      where: { requestId },
      select: { id: true, status: true, destinationFacilityId: true, destinationReference: true },
    });
    if (!issuance) throw new Error('Issuance was not persisted for the terminal request');
    expect(issuance.status).toBe('CREATED');
    expect(issuance?.destinationFacilityId).toBe(E2E_IDS.facilityA);
    expect(issuance?.destinationReference).toBe('P8 terminal carrier 1');

    await page.getByRole('button', { name: 'Confirm issuance' }).click();
    await expect
      .poll(
        async () =>
          (await db.issuance.findUnique({ where: { id: issuance!.id }, select: { status: true } }))
            ?.status,
      )
      .toBe('CONFIRMED');
    await expect
      .poll(async () => (await db.bloodRequest.findUnique({ where: { id: requestId } }))?.status)
      .toBe('FULFILLED');
    expect(
      (
        await db.bloodComponentUnit.findUnique({
          where: { id: E2E_IDS.terminalIsolationUnit },
          select: { state: true },
        })
      )?.state,
    ).toBe('ISSUED');
    await expect(page.getByText('Confirmed', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Confirm receipt' })).toBeVisible();

    await signOut(page);
    await signIn(page, E2E_EMAILS.terminalLab);
    const receiptResponse = await apiMutate(page, 'POST', `/issuances/${issuance!.id}/receive`, {
      receiptReference: 'Destination acceptance P8 terminal',
      idempotencyKey,
    });
    expect(receiptResponse.status()).toBe(200);
    const receiptResult = await apiJson<ReceiveResult>(receiptResponse);
    expect(receiptResult.idempotent).toBe(false);
    expect(receiptResult.issuance.status).toBe('RECEIVED_BY_DESTINATION');

    const receipt = await db.issuanceReceipt.findUnique({
      where: { issuanceId: issuance!.id },
      select: {
        facilityId: true,
        receivedByUserId: true,
        receiptReference: true,
        idempotencyKey: true,
      },
    });
    expect(receipt).not.toBeNull();
    expect(receipt?.facilityId).toBe(E2E_IDS.facilityA);
    expect(receipt?.receiptReference).toBe('Destination acceptance P8 terminal');
    expect(receipt?.idempotencyKey).toBe(idempotencyKey);
    expect(receipt?.receivedByUserId).toBe(E2E_IDS.terminalLabUser);

    const receivedUnit = await db.bloodComponentUnit.findUnique({
      where: { id: E2E_IDS.terminalIsolationUnit },
      select: { state: true, facilityId: true, receivedAt: true },
    });
    expect(receivedUnit?.state).toBe('RECEIVED_BY_DESTINATION');
    expect(receivedUnit?.facilityId).toBe(E2E_IDS.facilityA);
    expect(receivedUnit?.receivedAt).not.toBeNull();
    const receiptMovements = await db.inventoryMovement.count({
      where: {
        unitId: E2E_IDS.terminalIsolationUnit,
        movementType: 'ISSUANCE_RECEIVED',
        issuanceId: issuance!.id,
      },
    });
    expect(receiptMovements).toBe(1);
    expect(
      (
        await db.auditEvent.findFirst({
          where: { action: 'issuance.received', targetId: issuance!.id },
          select: { id: true },
        })
      )?.id,
    ).toBeTruthy();

    const retry = await apiMutate(page, 'POST', `/issuances/${issuance!.id}/receive`, {
      receiptReference: 'Destination acceptance P8 terminal',
      idempotencyKey,
    });
    expect(retry.status()).toBe(200);
    expect((await apiJson<ReceiveResult>(retry)).idempotent).toBe(true);
    expect(await db.issuanceReceipt.count({ where: { issuanceId: issuance!.id } })).toBe(1);
    expect(
      await db.inventoryMovement.count({
        where: {
          unitId: E2E_IDS.terminalIsolationUnit,
          movementType: 'ISSUANCE_RECEIVED',
        },
      }),
    ).toBe(1);

    await signOut(page);
    await signIn(page, E2E_EMAILS.adminFulfilment);
    await page.goto(`/requests/${requestId}`);
    await expect(page.getByText('Received by destination').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Confirm receipt' })).toHaveCount(0);
  } finally {
    await db.$disconnect();
  }
});
