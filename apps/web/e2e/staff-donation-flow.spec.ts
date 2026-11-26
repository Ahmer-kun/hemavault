import { expect, test } from '@playwright/test';
import { E2E_CODES, E2E_EMAILS, E2E_IDS } from './fixtures';
import { apiGet, apiJson, signIn } from './helpers';
import { createTerminalDb } from './terminal-fixtures';

interface DonationStateView {
  state: string;
  bloodGroup: string | null;
  volumeMl: number | null;
}

interface MovementView {
  movementType: string;
  toState: string | null;
}

test('creates, collects, screens, quarantines, releases, and moves a donation unit', async ({
  page,
}) => {
  const db = createTerminalDb();
  try {
    await signIn(page, E2E_EMAILS.admin);
    await page.goto('/donations/new');
    await page.getByLabel('Facility').selectOption(E2E_IDS.facilityA);
    await page.getByLabel('Donor public code').fill(E2E_CODES.terminalStaffDonor);
    await page.getByRole('button', { name: 'Schedule donation' }).click();
    await expect(page).toHaveURL(/\/donations\/[0-9a-f-]+$/);
    const donationId = page.url().split('/').pop();
    if (!donationId) throw new Error('Donation id missing from URL');

    await expect
      .poll(async () => (await db.donation.findUnique({ where: { id: donationId } }))?.state)
      .toBe('SCHEDULED');

    await page.getByRole('button', { name: 'Check in donor' }).click();
    await page
      .getByRole('dialog', { name: 'Check in this donor?' })
      .getByRole('button', { name: 'Check in donor' })
      .click();
    await expect
      .poll(async () => (await db.donation.findUnique({ where: { id: donationId } }))?.state)
      .toBe('CHECKED_IN');

    await page.getByRole('button', { name: 'Record collection' }).click();
    const collection = page.getByRole('dialog', { name: 'Record collection' });
    await collection.getByLabel('Volume (mL)').fill('450');
    await collection.getByLabel('Blood group').selectOption('A_POS');
    await collection.getByRole('button', { name: 'Record collection' }).click();
    await expect
      .poll(async () => (await db.donation.findUnique({ where: { id: donationId } }))?.state)
      .toBe('COLLECTED');

    await page.getByRole('button', { name: 'Start screening' }).click();
    const screening = page.getByRole('dialog', { name: 'Start screening' });
    await screening.getByLabel('Confirmed blood group').selectOption('A_POS');
    await screening
      .getByLabel('Screening notes')
      .fill('Automated browser journey; no clinical decision.');
    await screening.getByRole('button', { name: 'Start screening' }).click();
    await expect
      .poll(async () => (await db.donation.findUnique({ where: { id: donationId } }))?.state)
      .toBe('SCREENING');

    await page.getByRole('button', { name: 'Pass screening' }).click();
    await page
      .getByRole('dialog', { name: 'Pass screening?' })
      .getByRole('button', { name: 'Pass screening' })
      .click();
    await expect
      .poll(async () => (await db.donation.findUnique({ where: { id: donationId } }))?.state)
      .toBe('QUARANTINED');

    await page.getByRole('button', { name: 'Release to inventory' }).click();
    await page
      .getByRole('dialog', { name: 'Release donation to inventory?' })
      .getByRole('button', { name: 'Release donation' })
      .click();
    await expect
      .poll(async () => (await db.donation.findUnique({ where: { id: donationId } }))?.state)
      .toBe('RELEASED');

    const unit = await db.bloodComponentUnit.findFirst({
      where: { donationId },
      select: { id: true, state: true, facilityId: true, bloodGroup: true, expiresAt: true },
    });
    expect(unit).not.toBeNull();
    expect(unit?.state).toBe('QUARANTINED');
    expect(unit?.facilityId).toBe(E2E_IDS.facilityA);
    expect(unit?.bloodGroup).toBe('A_POS');
    expect(unit!.expiresAt.getTime()).toBeGreaterThan(Date.now());

    const donationResponse = await apiGet(page, `/donations/${donationId}`);
    expect(donationResponse.ok()).toBe(true);
    const donation = await apiJson<DonationStateView>(donationResponse);
    expect(donation.state).toBe('RELEASED');
    expect(donation.bloodGroup).toBe('A_POS');
    expect(donation.volumeMl).toBe(450);

    await page.goto(`/inventory/${unit!.id}`);
    await expect(page.getByRole('heading', { name: 'Movement ledger' })).toBeVisible();
    await page.getByRole('button', { name: 'Change state' }).click();
    const move = page.getByRole('dialog', { name: 'Change unit state' });
    await move.getByLabel('Target state').selectOption('AVAILABLE');
    await move
      .getByLabel('Reason (optional)')
      .fill('Terminal browser journey release to available.');
    await move.getByRole('button', { name: 'Apply transition' }).click();
    await expect
      .poll(
        async () =>
          (
            await db.bloodComponentUnit.findUnique({
              where: { id: unit!.id },
              select: { state: true },
            })
          )?.state,
      )
      .toBe('AVAILABLE');

    const movements = await db.inventoryMovement.findMany({
      where: { unitId: unit!.id },
      orderBy: { occurredAt: 'asc' },
      select: { movementType: true, toState: true },
    });
    const states = movements.map((movement) => movement.toState);
    expect(states).toContain('QUARANTINED');
    expect(states).toContain('AVAILABLE');
    expect(movements.map((movement) => movement.movementType)).toContain('CREATED');

    const movementsResponse = await apiGet(page, `/inventory/units/${unit!.id}/movements`);
    expect(movementsResponse.ok()).toBe(true);
    const apiMovements = await apiJson<MovementView[]>(movementsResponse);
    expect(apiMovements.some((movement) => movement.toState === 'AVAILABLE')).toBe(true);
    await expect(page.getByText('Available', { exact: true }).first()).toBeVisible();
  } finally {
    await db.$disconnect();
  }
});
