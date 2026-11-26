-- Issuance handoff/receipt (additive, forward-only, ADR-059).
-- Separates issuance receipt from transfer receipt: issued units move
-- ISSUED -> RECEIVED_BY_DESTINATION and record ISSUANCE_RECEIVED movements.
-- Isolated local PostgreSQL only; never deploy to Supabase from this tree.

ALTER TYPE "IssuanceStatus" ADD VALUE IF NOT EXISTS 'RECEIVED_BY_DESTINATION';
ALTER TYPE "InventoryMovementType" ADD VALUE IF NOT EXISTS 'ISSUANCE_RECEIVED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'ISSUANCE_RECEIVED';

ALTER TABLE "Issuance"
  ADD COLUMN "destinationFacilityId" TEXT,
  ADD COLUMN "handoffAt" TIMESTAMP(3),
  ADD COLUMN "handoffByUserId" TEXT,
  ADD COLUMN "receivedAt" TIMESTAMP(3),
  ADD COLUMN "receivedByUserId" TEXT,
  ADD COLUMN "receiptReference" TEXT;

ALTER TABLE "IssuanceItem" ADD COLUMN "receivedAt" TIMESTAMP(3);

CREATE TABLE "IssuanceReceipt" (
  "id" TEXT NOT NULL,
  "issuanceId" TEXT NOT NULL,
  "facilityId" TEXT NOT NULL,
  "receivedByUserId" TEXT,
  "destinationFacilityId" TEXT,
  "receiptReference" TEXT,
  "idempotencyKey" TEXT,
  "metadata" JSONB,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "IssuanceReceipt_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "IssuanceReceipt_issuanceId_key" ON "IssuanceReceipt"("issuanceId");
CREATE UNIQUE INDEX "IssuanceReceipt_facilityId_idempotencyKey_key" ON "IssuanceReceipt"("facilityId", "idempotencyKey");
CREATE INDEX "IssuanceReceipt_receivedAt_idx" ON "IssuanceReceipt"("receivedAt");
CREATE INDEX "Issuance_destinationFacilityId_idx" ON "Issuance"("destinationFacilityId");

ALTER TABLE "Issuance"
  ADD CONSTRAINT "Issuance_destinationFacilityId_fkey"
    FOREIGN KEY ("destinationFacilityId") REFERENCES "Facility"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "Issuance_handoffByUserId_fkey"
    FOREIGN KEY ("handoffByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "Issuance_receivedByUserId_fkey"
    FOREIGN KEY ("receivedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "IssuanceReceipt"
  ADD CONSTRAINT "IssuanceReceipt_issuanceId_fkey"
    FOREIGN KEY ("issuanceId") REFERENCES "Issuance"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "IssuanceReceipt_facilityId_fkey"
    FOREIGN KEY ("facilityId") REFERENCES "Facility"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "IssuanceReceipt_destinationFacilityId_fkey"
    FOREIGN KEY ("destinationFacilityId") REFERENCES "Facility"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "IssuanceReceipt_receivedByUserId_fkey"
    FOREIGN KEY ("receivedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
