import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class IssuanceItemDto {
  /** An active reservation item claims exactly one concrete inventory unit. */
  @IsUUID()
  reservationItemId!: string;
}

export class CreateIssuanceDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => IssuanceItemDto)
  items!: IssuanceItemDto[];

  @IsOptional()
  @IsString()
  @MaxLength(200)
  idempotencyKey?: string;

  /** Internal destination facility. Required before confirmation (ADR-059). */
  @IsOptional()
  @IsUUID()
  destinationFacilityId?: string;

  /** External pickup party or carrier reference when no internal facility applies. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  destinationReference?: string;
}
