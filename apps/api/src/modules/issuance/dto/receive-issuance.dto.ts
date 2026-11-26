import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ReceiveIssuanceDto {
  /** Carrier/delivery reference recorded on the immutable receipt event. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  receiptReference?: string;

  /** Destination-facility-scoped idempotency key for safe retries. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  idempotencyKey?: string;
}
