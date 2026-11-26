import { type ActorContext, canAtFacility, canGlobally } from '../../rbac/domain/policy';

/**
 * Resolves the facilities whose inventory the actor may read.
 *
 * `null` means the permission is held globally and no facility restriction
 * applies. A non-empty list restricts the query to those facilities. An empty
 * list means the actor holds no scoped read permission, so no inventory rows may
 * be returned.
 *
 * Inventory listing, aggregate summaries, and expiry queries must all use this
 * scope. Filtering only the detail endpoint would leak stock across facilities.
 */
export function inventoryReadScope(actor: ActorContext): string[] | null {
  if (canGlobally(actor, 'inventory.read')) return null;
  return [...actor.facilityPermissions.keys()].filter((facilityId) =>
    canAtFacility(actor, facilityId, 'inventory.read'),
  );
}
