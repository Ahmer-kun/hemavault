import { describe, expect, it, vi, beforeEach, Mock } from 'vitest';
import { Prisma, UnitState } from '@prisma/client';
import { PrismaService } from '../../../common/database/prisma.service';
import { ExpiryService } from './expiry.service';
import { ReservationService } from './reservation.service';

type TransactionCallback = (tx: Prisma.TransactionClient) => Promise<unknown>;
type MockFn = Mock<() => Promise<unknown>>;

describe('ReservationService', () => {
  let prisma: {
    reservation: { findUnique: MockFn };
    $transaction: Mock<(callback: TransactionCallback) => Promise<unknown>>;
  };
  let expiryService: {
    getEffectiveState: Mock<(unit: { state: UnitState; expiresAt: Date }) => UnitState>;
  };
  let service: ReservationService;

  beforeEach(() => {
    expiryService = { getEffectiveState: vi.fn().mockReturnValue(UnitState.AVAILABLE) };
    prisma = {
      reservation: { findUnique: vi.fn() },
      $transaction: vi.fn(),
    };
    service = new ReservationService(
      prisma as unknown as PrismaService,
      expiryService as unknown as ExpiryService,
    );
  });

  it('returns existing reservation for idempotent retry', async () => {
    prisma.reservation.findUnique.mockResolvedValue({ id: 'r1', items: [] });
    const result = await service.reserveUnit({
      unitId: 'u1',
      facilityId: 'f1',
      idempotencyKey: 'k1',
    });
    expect(result.idempotent).toBe(true);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects reservation for expired unit', async () => {
    expiryService.getEffectiveState.mockReturnValue(UnitState.EXPIRED);
    const tx = {
      reservation: { findUnique: vi.fn().mockResolvedValue(null), create: vi.fn() },
      reservationItem: { findFirst: vi.fn().mockResolvedValue(null) },
      bloodComponentUnit: { updateMany: vi.fn() },
      inventoryMovement: { create: vi.fn() },
      $queryRaw: vi.fn().mockResolvedValue([
        {
          id: 'u1',
          state: UnitState.AVAILABLE,
          expiresAt: new Date(Date.now() - 1),
          facilityId: 'f1',
        },
      ]),
    };
    prisma.$transaction.mockImplementation(async (fn) =>
      fn(tx as unknown as Prisma.TransactionClient),
    );

    await expect(service.reserveUnit({ unitId: 'u1', facilityId: 'f1' })).rejects.toThrow(
      'UNIT_NOT_AVAILABLE',
    );
  });

  it('rejects when unit already has active reservation', async () => {
    const tx = {
      reservation: { findUnique: vi.fn().mockResolvedValue(null), create: vi.fn() },
      reservationItem: { findFirst: vi.fn().mockResolvedValue({ id: 'ri1' }) },
      bloodComponentUnit: { updateMany: vi.fn() },
      inventoryMovement: { create: vi.fn() },
      $queryRaw: vi.fn().mockResolvedValue([
        {
          id: 'u1',
          state: UnitState.AVAILABLE,
          expiresAt: new Date(Date.now() + 86400000),
          facilityId: 'f1',
        },
      ]),
    };
    prisma.$transaction.mockImplementation(async (fn) =>
      fn(tx as unknown as Prisma.TransactionClient),
    );

    await expect(service.reserveUnit({ unitId: 'u1', facilityId: 'f1' })).rejects.toThrow(
      'UNIT_ALREADY_RESERVED',
    );
  });
});
