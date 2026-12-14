import { Transform, plainToInstance } from 'class-transformer';
import {
  IsDefined,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  validateSync,
} from 'class-validator';
import { BadRequestException } from '@nestjs/common';

import {
  ASSIGNMENT_DECLINE_REASONS,
  FAILURE_REASON_CODES,
  RIDER_REQUESTABLE_STATUSES,
  type AssignmentDeclineReason,
  type FailureReason,
  type ParcelStatus,
  type PaymentType,
} from '../../common/domain';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class BulkParcelRowDto {
  @IsUUID()
  zoneId!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  receiverName!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  receiverPhone!: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  receiverAddress!: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  area?: string;

  @IsOptional()
  @IsIn(['COD', 'PREPAID'])
  paymentType?: PaymentType;

  @IsInt()
  @Min(0)
  codAmount!: number;
}

export class BulkParcelsDto {
  @IsDefined()
  parcels!: string | BulkParcelRowDto[];
}

/**
 * Multipart bodies deliver `parcels` as a JSON string, JSON bodies deliver an
 * array. Both are validated row by row here so one endpoint accepts either.
 */
export function parseBulkParcels(input: string | BulkParcelRowDto[]): BulkParcelRowDto[] {
  let raw: unknown = input;
  if (typeof raw === 'string') {
    // Strips a UTF-8 BOM some form encoders add before the JSON body.
    const text = raw.replace(/^\uFEFF/, '').trim();
    try {
      raw = JSON.parse(text);
    } catch {
      throw new BadRequestException('parcels must be a valid JSON array');
    }
  }
  if (!Array.isArray(raw)) {
    throw new BadRequestException('parcels must be an array');
  }
  if (raw.length < 1) {
    throw new BadRequestException('Add at least one parcel');
  }
  if (raw.length > 50) {
    throw new BadRequestException('A batch can hold at most 50 parcels');
  }

  return raw.map((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new BadRequestException(`Parcel ${index + 1} must be an object`);
    }
    const row = plainToInstance(BulkParcelRowDto, item);
    const errors = validateSync(row, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    if (errors.length > 0) {
      const detail = errors
        .flatMap((error) => Object.values(error.constraints ?? {}))
        .join('; ');
      throw new BadRequestException(`Parcel ${index + 1}: ${detail}`);
    }
    return row;
  });
}

export class UpdateReceiverDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  receiverName?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  receiverPhone?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  receiverAddress?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  area?: string;

  @IsOptional()
  @IsIn(['COD', 'PREPAID'])
  paymentType?: PaymentType;

  @IsOptional()
  @IsInt()
  @Min(0)
  codAmount?: number;
}

export class DeclineAssignmentDto {
  @IsIn(ASSIGNMENT_DECLINE_REASONS as unknown as string[])
  reason!: AssignmentDeclineReason;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(240)
  note?: string;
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
