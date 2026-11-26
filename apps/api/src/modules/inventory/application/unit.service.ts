import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/database/prisma.service';
import { Prisma, UnitState } from '@prisma/client';
import { InventoryMovementService } from './inventory-movement.service';

@Injectable()
export class UnitService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly movementService: InventoryMovementService,
  ) {}

  /**
   * `facilityIds` is the caller's read scope from `inventoryReadScope`.
   * `undefined` means unscoped access (global permission) and is only passed
   * after that function returns `null`.
   */
  list(facilityId?: string, facilityIds?: readonly string[]) {
    const where: Prisma.BloodComponentUnitWhereInput = {};
    if (facilityId) where.facilityId = facilityId;
    else if (facilityIds) where.facilityId = { in: [...facilityIds] };
    return this.prisma.bloodComponentUnit.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: { componentType: true, storageLocation: true, facility: true },
    });
  }

  findById(id: string) {
    return this.prisma.bloodComponentUnit.findUnique({
      where: { id },
      include: {
        componentType: true,
        storageLocation: true,
        facility: true,
        movements: { orderBy: { occurredAt: 'asc' } },
      },
    });
  }

  summary(facilityIds?: readonly string[]) {
    return this.prisma.bloodComponentUnit.groupBy({
      by: ['state'],
      where: facilityIds ? { facilityId: { in: [...facilityIds] } } : undefined,
      _count: { state: true },
    });
  }

  expiring(days = 7, facilityIds?: readonly string[]) {
    const now = new Date();
    const cutoff = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
    return this.prisma.bloodComponentUnit.findMany({
      where: {
        state: UnitState.AVAILABLE,
        expiresAt: { gte: now, lte: cutoff },
        ...(facilityIds ? { facilityId: { in: [...facilityIds] } } : {}),
      },
      orderBy: { expiresAt: 'asc' },
    });
  }

  async quarantine(unitId: string, actorUserId?: string) {
    return this.movementService.recordMovement({
      unitId,
      movementType: 'QUARANTINED',
      toState: UnitState.QUARANTINED,
      actorUserId,
    });
  }

  async discard(unitId: string, actorUserId?: string, reason?: string) {
    return this.movementService.recordMovement({
      unitId,
      movementType: 'DISCARDED',
      toState: UnitState.DISCARDED,
      actorUserId,
      reason,
    });
  }

  async move(
    unitId: string,
    toState: UnitState,
    movementType: string,
    actorUserId?: string,
    reason?: string,
  ) {
    return this.movementService.recordMovement({
      unitId,
      movementType,
      toState,
      actorUserId,
      reason,
    });
  }
}
