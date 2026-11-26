import { Injectable } from '@nestjs/common';
import { UnitState } from '@prisma/client';
import { InventoryMovementService } from './inventory-movement.service';

@Injectable()
export class ReconciliationService {
  constructor(private readonly movementService: InventoryMovementService) {}

  async reconcile(unitId: string, toState: UnitState, actorUserId?: string, reason?: string) {
    return this.movementService.recordMovement({
      unitId,
      movementType: 'RECONCILED',
      toState,
      actorUserId,
      reason,
    });
  }
}
