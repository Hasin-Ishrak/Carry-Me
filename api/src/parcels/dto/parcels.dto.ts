import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

import {
  FAILURE_REASON_CODES,
  RIDER_REQUESTABLE_STATUSES,
  type FailureReason,
  type ParcelStatus,
  type PaymentType,
} from '../../common/domain';

export class BulkParcelRowDto {
  @IsUUID()
  zoneId!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  receiverName!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  receiverPhone!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  receiverAddress!: string;

  @IsOptional()
  @IsIn(['COD', 'PREPAID'])
  paymentType?: PaymentType;

  @IsInt()
  @Min(0)
  codAmount!: number;
}

export class BulkParcelsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => BulkParcelRowDto)
  parcels!: BulkParcelRowDto[];
}

export class UpdateReceiverDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  receiverName?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  receiverPhone?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  receiverAddress?: string;
}

export class AssignParcelDto {
  @IsUUID()
  riderId!: string;
}

export class ChangeParcelStatusDto {
  @IsIn(RIDER_REQUESTABLE_STATUSES as unknown as string[])
  status!: ParcelStatus;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  note?: string;

  @IsOptional()
  @IsIn(FAILURE_REASON_CODES as unknown as string[])
  reasonCode?: FailureReason;
}
